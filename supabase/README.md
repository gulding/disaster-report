# Supabase Database & Security Setup

Run the SQL files in `supabase/migrations/` **in order** inside your Supabase Dashboard → **SQL Editor**:

1. `001_initial_schema.sql` — Ensures the base `reports` table exists.
2. `002_security_hardening.sql` — Adds `CHECK` constraints, RBAC (`user_roles`), `status_history` audit log, server-side 5-minute cooldown trigger, hybrid moderation, privacy-safe `public_reports` view, and single-use `anon_claim_tokens` transfer RPC.
3. `003_storage_hardening.sql` — Enforces 5 MB max size, JPG/PNG/WebP MIME allowlist, and user-scoped folder policies on `report-photos`.
4. `004_bans_and_public_history.sql` — Adds moderator-managed `banned_users` blocking and privacy-safe `public_status_history` timeline view (omits moderator IDs).
5. `005_confirmations_and_address.sql` — Adds human-readable `adresa` & `opcina` fields, privacy-preserving `report_confirmations` upvotes (`confirmations_count`), and enables Supabase Realtime on `public.reports`.

## Promote Your Account to Admin (for the DaisyUI Admin Dashboard)

After signing up with your own email, find your User UUID in **Authentication → Users** and run:

```sql
INSERT INTO public.user_roles (user_id, role)
VALUES ('YOUR-USER-UUID-HERE', 'admin')
ON CONFLICT (user_id) DO UPDATE SET role = 'admin';
```

## Enable Bot Protection (Recommended)

1. Go to **Authentication → Attack Protection** in the Supabase Dashboard.
2. Enable **CAPTCHA protection** with **Cloudflare Turnstile** (free tier) to protect anonymous sign-ins and registrations from bot floods.
3. Under **Authentication → Rate Limits**, keep strict per-IP limits on anonymous sign-ins.
