-- 002_security_hardening.sql
-- Defense-in-depth PostgreSQL hardening:
--   1. Moderation columns & strict CHECK constraints (NOT VALID preserves legacy test rows)
--   2. Role-Based Access Control (citizen / moderator / admin)
--   3. Status & moderation audit trail (status_history)
--   4. Server-side 5-minute anti-spam cooldown trigger & hybrid moderation
--   5. Privacy-safe public_reports view (never leaks user_id)
--   6. Cryptographic one-time claim token handshake for linking anonymous reports

-- ============================================================================
-- 1. Columns & Constraints on public.reports
-- ============================================================================
ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS moderation_status TEXT NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS moderation_reason TEXT,
  ADD COLUMN IF NOT EXISTS nadlezna_institucija TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now());

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reports_kategorija_check') THEN
    ALTER TABLE public.reports
      ADD CONSTRAINT reports_kategorija_check
      CHECK (kategorija IN ('rupa', 'pozar', 'poplava', 'zemljotres', 'kliziste', 'infrastruktura'))
      NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reports_prioritet_check') THEN
    ALTER TABLE public.reports
      ADD CONSTRAINT reports_prioritet_check
      CHECK (prioritet IN ('nizak', 'srednji', 'visok', 'kritican'))
      NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reports_status_check') THEN
    ALTER TABLE public.reports
      ADD CONSTRAINT reports_status_check
      CHECK (status IN ('novo', 'u_obradi', 'rijeseno'))
      NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reports_moderation_status_check') THEN
    ALTER TABLE public.reports
      ADD CONSTRAINT reports_moderation_status_check
      CHECK (moderation_status IN ('pending', 'approved', 'rejected'))
      NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reports_opis_length_check') THEN
    ALTER TABLE public.reports
      ADD CONSTRAINT reports_opis_length_check
      CHECK (char_length(trim(opis)) BETWEEN 5 AND 2000)
      NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reports_photos_limit_check') THEN
    ALTER TABLE public.reports
      ADD CONSTRAINT reports_photos_limit_check
      CHECK (coalesce(array_length(photos, 1), 0) <= 3)
      NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reports_bih_bounds_check') THEN
    ALTER TABLE public.reports
      ADD CONSTRAINT reports_bih_bounds_check
      CHECK (latitude BETWEEN 42.5 AND 45.3 AND longitude BETWEEN 15.7 AND 19.7)
      NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_reports_created_at ON public.reports (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_user_created ON public.reports (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_moderation ON public.reports (moderation_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_kategorija ON public.reports (kategorija);

-- ============================================================================
-- 2. Role-Based Access Control (user_roles)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('citizen', 'moderator', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own role" ON public.user_roles;
CREATE POLICY "Users can read own role"
  ON public.user_roles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.is_moderator()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role IN ('moderator', 'admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_moderator() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_moderator() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- ============================================================================
-- 3. Status & Moderation Audit Log (status_history)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
  old_status TEXT,
  new_status TEXT NOT NULL,
  old_moderation_status TEXT,
  new_moderation_status TEXT,
  changed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  komentar TEXT,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_status_history_report ON public.status_history (report_id, changed_at DESC);

ALTER TABLE public.status_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Moderators and report owners read history" ON public.status_history;
CREATE POLICY "Moderators and report owners read history"
  ON public.status_history
  FOR SELECT
  TO authenticated
  USING (
    public.is_moderator()
    OR EXISTS (
      SELECT 1 FROM public.reports r
      WHERE r.id = status_history.report_id
        AND r.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Moderators can insert history notes" ON public.status_history;
CREATE POLICY "Moderators can insert history notes"
  ON public.status_history
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_moderator() AND changed_by = auth.uid());

CREATE OR REPLACE FUNCTION public.log_report_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := timezone('utc'::text, now());

  IF OLD.status IS DISTINCT FROM NEW.status
     OR OLD.moderation_status IS DISTINCT FROM NEW.moderation_status THEN
    INSERT INTO public.status_history (
      report_id,
      old_status,
      new_status,
      old_moderation_status,
      new_moderation_status,
      changed_by,
      komentar
    ) VALUES (
      NEW.id,
      OLD.status,
      NEW.status,
      OLD.moderation_status,
      NEW.moderation_status,
      auth.uid(),
      NEW.moderation_reason
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reports_audit_changes ON public.reports;
CREATE TRIGGER trg_reports_audit_changes
  BEFORE UPDATE ON public.reports
  FOR EACH ROW
  EXECUTE FUNCTION public.log_report_changes();

-- ============================================================================
-- 4. Server-Side Insert Guard: Cooldown + Hybrid Moderation + Institution Map
-- ============================================================================
CREATE OR REPLACE FUNCTION public.guard_report_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_is_anon BOOLEAN := true;
  v_is_mod BOOLEAN := false;
  v_caller_role TEXT := coalesce(current_setting('request.jwt.claim.role', true), '');
BEGIN
  -- Enforce authenticated ownership unless explicitly inserted by trusted service_role (Rust Gateway)
  IF v_caller_role <> 'service_role' THEN
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'AUTH_REQUIRED: Morate imati aktivnu sesiju.';
    END IF;
    NEW.user_id := auth.uid();
  END IF;

  IF NEW.user_id IS NULL THEN
    RAISE EXCEPTION 'USER_ID_REQUIRED: Prijava mora biti povezana sa sesijom.';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = NEW.user_id AND role IN ('moderator', 'admin')
  ) INTO v_is_mod;

  SELECT coalesce(u.is_anonymous, true)
  INTO v_is_anon
  FROM auth.users u
  WHERE u.id = NEW.user_id;

  -- Server-side 5-minute anti-spam cooldown (unbypassable)
  IF NOT v_is_mod THEN
    IF EXISTS (
      SELECT 1
      FROM public.reports r
      WHERE r.user_id = NEW.user_id
        AND r.created_at > (timezone('utc'::text, now()) - interval '5 minutes')
    ) THEN
      RAISE EXCEPTION 'COOLDOWN_ACTIVE: Molimo sačekajte 5 minuta prije nove prijave.';
    END IF;

    -- Citizens cannot self-approve statuses on insert
    NEW.status := 'novo';
    NEW.moderation_reason := NULL;

    -- Hybrid moderation: anonymous reports containing photos await quick moderator approval
    IF v_is_anon AND coalesce(array_length(NEW.photos, 1), 0) > 0 THEN
      NEW.moderation_status := 'pending';
    ELSE
      NEW.moderation_status := 'approved';
    END IF;
  END IF;

  -- Auto-populate responsible BiH institution if omitted
  IF NEW.nadlezna_institucija IS NULL THEN
    NEW.nadlezna_institucija := CASE NEW.kategorija
      WHEN 'rupa' THEN 'Komunalno preduzeće / Direkcija za ceste'
      WHEN 'pozar' THEN 'Vatrogasna brigada / MUP'
      WHEN 'poplava' THEN 'Civilna zaštita'
      WHEN 'zemljotres' THEN 'Civilna zaštita / Seizmološki zavod'
      WHEN 'kliziste' THEN 'Civilna zaštita / Geološki zavod'
      WHEN 'infrastruktura' THEN 'Komunalno preduzeće / Općina'
      ELSE 'Nadležna općinska služba'
    END;
  END IF;

  NEW.opis := trim(NEW.opis);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reports_guard_insert ON public.reports;
CREATE TRIGGER trg_reports_guard_insert
  BEFORE INSERT ON public.reports
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_report_insert();

-- ============================================================================
-- 5. Hardened RLS Policies on public.reports & Privacy-Safe Public View
-- ============================================================================
DROP POLICY IF EXISTS "Allow public inserts" ON public.reports;
DROP POLICY IF EXISTS "Allow public reads" ON public.reports;
DROP POLICY IF EXISTS "Allow individual update" ON public.reports;
DROP POLICY IF EXISTS "Owners and moderators can read reports" ON public.reports;
DROP POLICY IF EXISTS "Authenticated users can insert own reports" ON public.reports;
DROP POLICY IF EXISTS "Moderators can update reports" ON public.reports;
DROP POLICY IF EXISTS "Admins can delete reports" ON public.reports;

CREATE POLICY "Owners and moderators can read reports"
  ON public.reports
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_moderator());

CREATE POLICY "Authenticated users can insert own reports"
  ON public.reports
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND user_id = auth.uid()
    AND status = 'novo'
  );

CREATE POLICY "Moderators can update reports"
  ON public.reports
  FOR UPDATE
  TO authenticated
  USING (public.is_moderator())
  WITH CHECK (public.is_moderator());

CREATE POLICY "Admins can delete reports"
  ON public.reports
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Public map view: intentionally omits user_id & moderation_reason,
-- and exposes ONLY approved reports to anon & authenticated clients.
CREATE OR REPLACE VIEW public.public_reports
WITH (security_invoker = false)
AS
SELECT
  id,
  kategorija,
  opis,
  latitude,
  longitude,
  status,
  prioritet,
  photos,
  nadlezna_institucija,
  created_at,
  updated_at
FROM public.reports
WHERE moderation_status = 'approved';

GRANT SELECT ON public.public_reports TO anon, authenticated;

-- ============================================================================
-- 6. Secure One-Time Claim-Token Handshake for Anonymous Report Transfer
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.anon_claim_tokens (
  token UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  anon_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (timezone('utc'::text, now()) + interval '10 minutes'),
  used_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_anon_claim_tokens_expires ON public.anon_claim_tokens (expires_at);

ALTER TABLE public.anon_claim_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anon user can create own claim token" ON public.anon_claim_tokens;
CREATE POLICY "Anon user can create own claim token"
  ON public.anon_claim_tokens
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = anon_user_id);

DROP POLICY IF EXISTS "Anon user can read own claim token" ON public.anon_claim_tokens;
CREATE POLICY "Anon user can read own claim token"
  ON public.anon_claim_tokens
  FOR SELECT
  TO authenticated
  USING (auth.uid() = anon_user_id);

-- Drop legacy unsafe signature that accepted any raw UUID without proving ownership
DROP FUNCTION IF EXISTS public.link_anonymous_reports(UUID);

CREATE OR REPLACE FUNCTION public.link_anonymous_reports(p_claim_token UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_caller_is_anon BOOLEAN;
  v_anon_id UUID;
  v_target_is_anon BOOLEAN;
  v_updated_count INTEGER := 0;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED: Morate biti prijavljeni.';
  END IF;

  SELECT coalesce(is_anonymous, true)
  INTO v_caller_is_anon
  FROM auth.users
  WHERE id = v_caller_id;

  IF v_caller_is_anon THEN
    RAISE EXCEPTION 'PERMANENT_ACCOUNT_REQUIRED: Prijave se mogu prenijeti samo na registrovan račun.';
  END IF;

  -- Atomically consume the unexpired, single-use claim token
  UPDATE public.anon_claim_tokens
  SET used_at = timezone('utc'::text, now())
  WHERE token = p_claim_token
    AND used_at IS NULL
    AND expires_at > timezone('utc'::text, now())
  RETURNING anon_user_id INTO v_anon_id;

  IF v_anon_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_CLAIM_TOKEN: Token za prenos prijava je nevažeći ili je istekao.';
  END IF;

  IF v_anon_id = v_caller_id THEN
    RETURN 0;
  END IF;

  SELECT coalesce(is_anonymous, false)
  INTO v_target_is_anon
  FROM auth.users
  WHERE id = v_anon_id;

  IF NOT v_target_is_anon THEN
    RAISE EXCEPTION 'INVALID_SOURCE_ACCOUNT: Izvorni račun nije anoniman.';
  END IF;

  UPDATE public.reports
  SET user_id = v_caller_id
  WHERE user_id = v_anon_id;

  GET DIAGNOSTICS v_updated_count = ROW_COUNT;

  -- Clean up expired tokens opportunistically
  DELETE FROM public.anon_claim_tokens
  WHERE expires_at < timezone('utc'::text, now()) - interval '1 day';

  RETURN v_updated_count;
END;
$$;

REVOKE ALL ON FUNCTION public.link_anonymous_reports(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.link_anonymous_reports(UUID) TO authenticated;
