-- 004_bans_and_public_history.sql
-- Adds:
--   1. `public.banned_users` table (moderator/admin controlled) + trigger enforcement
--   2. Privacy-safe `public.public_status_history` view (omits moderator `changed_by` UUIDs)

-- ============================================================================
-- 1. Spammer Ban Table (public.banned_users)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.banned_users (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  reason TEXT,
  banned_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  banned_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.banned_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Moderators can view banned users" ON public.banned_users;
CREATE POLICY "Moderators can view banned users"
  ON public.banned_users
  FOR SELECT
  TO authenticated
  USING (public.is_moderator());

DROP POLICY IF EXISTS "Moderators can ban non-staff users" ON public.banned_users;
CREATE POLICY "Moderators can ban non-staff users"
  ON public.banned_users
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_moderator()
    AND banned_by = auth.uid()
    AND NOT EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = banned_users.user_id
        AND ur.role IN ('moderator', 'admin')
    )
  );

DROP POLICY IF EXISTS "Moderators can unban users" ON public.banned_users;
CREATE POLICY "Moderators can unban users"
  ON public.banned_users
  FOR DELETE
  TO authenticated
  USING (public.is_moderator());

-- ============================================================================
-- 2. Enforce Bans inside public.guard_report_insert()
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

  -- Block banned users immediately (even after 5-minute cooldown expires)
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

  NEW.opis := trim(NEW.opis);
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 3. Privacy-Safe Public Status History View (omits moderator `changed_by`)
-- ============================================================================
CREATE OR REPLACE VIEW public.public_status_history
WITH (security_invoker = false)
AS
SELECT
  h.id,
  h.report_id,
  h.old_status,
  h.new_status,
  h.komentar,
  h.changed_at
FROM public.status_history h
INNER JOIN public.reports r ON r.id = h.report_id
WHERE r.moderation_status = 'approved';

GRANT SELECT ON public.public_status_history TO anon, authenticated;
