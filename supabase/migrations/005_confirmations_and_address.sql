-- 005_confirmations_and_address.sql
-- Adds:
--   1. Human-readable address (`adresa`) & municipality (`opcina`) columns on `public.reports`
--   2. Privacy-preserving citizen confirmation / upvote table (`public.report_confirmations`)
--      with atomic cached `confirmations_count` on `public.reports`
--   3. Preserves `updated_at` when only `confirmations_count` changes (prevents false notification bumps)
--   4. Updates `public.public_reports` view to expose `adresa`, `opcina`, and `confirmations_count`
--   5. Safely enables Supabase Realtime replication for `public.reports`

-- ============================================================================
-- 1. Address, Municipality & Confirmations Count Columns on public.reports
-- ============================================================================
ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS adresa TEXT,
  ADD COLUMN IF NOT EXISTS opcina TEXT,
  ADD COLUMN IF NOT EXISTS confirmations_count INTEGER NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reports_adresa_length_check') THEN
    ALTER TABLE public.reports
      ADD CONSTRAINT reports_adresa_length_check
      CHECK (adresa IS NULL OR char_length(trim(adresa)) <= 200)
      NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reports_opcina_length_check') THEN
    ALTER TABLE public.reports
      ADD CONSTRAINT reports_opcina_length_check
      CHECK (opcina IS NULL OR char_length(trim(opcina)) <= 100)
      NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reports_confirmations_nonneg_check') THEN
    ALTER TABLE public.reports
      ADD CONSTRAINT reports_confirmations_nonneg_check
      CHECK (confirmations_count >= 0)
      NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_reports_opcina ON public.reports (opcina);
CREATE INDEX IF NOT EXISTS idx_reports_confirmations ON public.reports (confirmations_count DESC);

-- ============================================================================
-- 2. Citizen Confirmations / Upvotes Table (1 vote per report per user)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.report_confirmations (
  report_id UUID NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  PRIMARY KEY (report_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_report_confirmations_user ON public.report_confirmations (user_id);

ALTER TABLE public.report_confirmations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own confirmations" ON public.report_confirmations;
CREATE POLICY "Users can read own confirmations"
  ON public.report_confirmations
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_moderator());

DROP POLICY IF EXISTS "Non-banned authenticated users can confirm approved reports" ON public.report_confirmations;
CREATE POLICY "Non-banned authenticated users can confirm approved reports"
  ON public.report_confirmations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND user_id = auth.uid()
    AND NOT EXISTS (
      SELECT 1 FROM public.banned_users b WHERE b.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1
      FROM public.reports r
      WHERE r.id = report_confirmations.report_id
        AND r.moderation_status = 'approved'
    )
  );

DROP POLICY IF EXISTS "Users can withdraw own confirmations" ON public.report_confirmations;
CREATE POLICY "Users can withdraw own confirmations"
  ON public.report_confirmations
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Keep `public.reports.confirmations_count` accurately synchronized
CREATE OR REPLACE FUNCTION public.sync_report_confirmations_count()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.reports
    SET confirmations_count = confirmations_count + 1
    WHERE id = NEW.report_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.reports
    SET confirmations_count = GREATEST(0, confirmations_count - 1)
    WHERE id = OLD.report_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_confirmations_count ON public.report_confirmations;
CREATE TRIGGER trg_sync_confirmations_count
  AFTER INSERT OR DELETE ON public.report_confirmations
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_report_confirmations_count();

-- ============================================================================
-- 3. Refine Insert & Audit Triggers
--    - Citizens cannot spoof `confirmations_count` on insert
--    - Upvotes do not bump `updated_at` (prevents false notification triggers)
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
  IF v_caller_role <> 'service_role' THEN
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'AUTH_REQUIRED: Morate imati aktivnu sesiju.';
    END IF;
    NEW.user_id := auth.uid();
  END IF;

  IF NEW.user_id IS NULL THEN
    RAISE EXCEPTION 'USER_ID_REQUIRED: Prijava mora biti povezana sa sesijom.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.banned_users b WHERE b.user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'USER_BANNED: Vaš račun je blokiran zbog zloupotrebe.';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = NEW.user_id AND role IN ('moderator', 'admin')
  ) INTO v_is_mod;

  SELECT coalesce(u.is_anonymous, true)
  INTO v_is_anon
  FROM auth.users u
  WHERE u.id = NEW.user_id;

  IF NOT v_is_mod THEN
    IF EXISTS (
      SELECT 1
      FROM public.reports r
      WHERE r.user_id = NEW.user_id
        AND r.created_at > (timezone('utc'::text, now()) - interval '5 minutes')
    ) THEN
      RAISE EXCEPTION 'COOLDOWN_ACTIVE: Molimo sačekajte 5 minuta prije nove prijave.';
    END IF;

    NEW.status := 'novo';
    NEW.moderation_reason := NULL;

    IF v_is_anon AND coalesce(array_length(NEW.photos, 1), 0) > 0 THEN
      NEW.moderation_status := 'pending';
    ELSE
      NEW.moderation_status := 'approved';
    END IF;
  END IF;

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

  NEW.confirmations_count := 0;
  NEW.adresa := NULLIF(left(trim(coalesce(NEW.adresa, '')), 200), '');
  NEW.opcina := NULLIF(left(trim(coalesce(NEW.opcina, '')), 100), '');
  NEW.opis := trim(NEW.opis);
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.log_report_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status
     OR OLD.moderation_status IS DISTINCT FROM NEW.moderation_status
     OR OLD.opis IS DISTINCT FROM NEW.opis
     OR OLD.kategorija IS DISTINCT FROM NEW.kategorija
     OR OLD.prioritet IS DISTINCT FROM NEW.prioritet
     OR OLD.adresa IS DISTINCT FROM NEW.adresa
     OR OLD.opcina IS DISTINCT FROM NEW.opcina THEN
    NEW.updated_at := timezone('utc'::text, now());
  END IF;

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

-- ============================================================================
-- 4. Update Privacy-Safe Public Reports View
--    NOTE: New columns MUST be appended at the end for CREATE OR REPLACE VIEW
-- ============================================================================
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
  updated_at,
  adresa,
  opcina,
  confirmations_count
FROM public.reports
WHERE moderation_status = 'approved';

GRANT SELECT ON public.public_reports TO anon, authenticated;

-- ============================================================================
-- 5. Enable Supabase Realtime on public.reports (idempotent)
-- ============================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.reports;
    EXCEPTION
      WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
