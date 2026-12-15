# Security Policy & Architecture — Prijavi Problem BiH

## Defense-in-Depth Layers

1. **Authentication & Anonymous Session Ownership**
   - Every mobile and web reporter receives an authenticated Supabase UUID (anonymous or permanent email/password).
   - Optional **Cloudflare Turnstile** CAPTCHA protection (`VITE_TURNSTILE_SITE_KEY`) guards anonymous sign-ins against bot floods.
   - Upgrading an anonymous session via registration (`updateUser`) preserves the original UUID.
   - Logging into an existing account transfers prior anonymous reports through a **single-use, 10-minute cryptographic claim token** (`public.anon_claim_tokens` + `public.link_anonymous_reports(p_claim_token)`), eliminating unauthorized report hijacking.

2. **Database Hardening (`supabase/migrations/002` & `004`)**
   - Strict PostgreSQL `CHECK` constraints enforce valid categories, priorities, statuses, description length (5–2000 chars), max 3 photos, and Bosnia & Herzegovina bounds.
   - Server-side `BEFORE INSERT` trigger enforces an unbypassable **5-minute anti-spam cooldown** per account, blocks **banned accounts** (`public.banned_users`), and applies **hybrid moderation** (anonymous reports with photos start as `pending` until reviewed by a moderator).
   - Direct `SELECT` on `public.reports` is restricted to report owners and moderators; the public map reads exclusively from `public.public_reports` (omits `user_id`) and `public.public_status_history` (omits `changed_by` moderator IDs).
   - Role-Based Access Control (`public.user_roles`) ensures only `moderator`/`admin` users can approve/reject reports, ban repeat spammers, or advance statuses (`novo → u_obradi → rijeseno`), with all transitions audited in `public.status_history`. Only `admin` users can permanently delete spam reports and their photos.

3. **Citizen Privacy (PII Guardrails)**
   - Mobile, Web, and the Rust Security Gateway enforce a deterministic **Bosnian JMBG (Mod-11 checksum)** and **BiH phone number** blocker so citizens cannot accidentally publish personal identification or phone numbers onto the public map.

4. **Storage & Media Security (`003_storage_hardening.sql` + `rust-api/`)**
   - Supabase Storage enforces a 5 MB cap, `image/jpeg`, `image/png`, `image/webp` MIME allowlist, and user-scoped folder isolation (`<auth.uid()>/<filename>`).
   - When routing submissions through the **Rust Security Gateway (`rust-api/`)**, uploads undergo magic-byte inspection, 4096×4096 / 64 MiB decompression-bomb limits, automatic downscaling, **complete EXIF GPS/device metadata stripping**, and exact BiH GeoJSON polygon validation before entering Storage or PostgreSQL.

5. **Web Portal Hardening (`web/`)**
   - Strict Content Security Policy (`CSP`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and Nginx production security headers.
   - Zero `dangerouslySetInnerHTML` usage for user content; all admin actions are enforced server-side by PostgreSQL RLS.

## Reporting a Vulnerability

If you discover a security issue, please avoid opening a public issue with exploit details. Contact the repository maintainer directly via GitHub security advisories.
