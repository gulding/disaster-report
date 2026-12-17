# Prijavi Problem BiH

**Prijavi Problem BiH** is a full-stack civic reporting platform for citizens of Bosnia and Herzegovina to report local infrastructure issues and natural disasters (potholes, fires, floods, earthquakes, landslides, infrastructure damage) with defense-in-depth security, anonymous-to-account session migration, PII protection, media sanitization, and municipal moderation.

## Architecture

| Directory | Stack | Purpose |
| :--- | :--- | :--- |
| `mobile/` | React Native 0.88, Expo SDK 58, Expo Router 58, TypeScript 6 | Citizen mobile app (Android/iOS + Web fallback) featuring **Bento Civic Soft** UI, slide-in **Notification Sidebar**, high-accuracy GPS pin picker with reverse-geocoded BiH street addresses, clustered native maps, citizen upvotes (`Potvrdi problem`), nearby duplicate warnings, offline draft queue with auto-sync, status history timeline, and anonymous session support. |
| `web/` | React 19, Vite 6, TypeScript, **Tailwind CSS v4 + DaisyUI 5**, Leaflet + OpenStreetMap | Public BiH map & Bento KPI portal with zoom-aware marker clustering, municipality filtering, citizen upvotes, shareable deep-links (`?report=<id>`), automatic **Notification Sidebar** with live resolution toasts, optional Turnstile CAPTCHA report form with reverse geocoding & duplicate detection, and protected **Admin & Moderation Dashboard** (`/admin`) with CSV export, resolution analytics, spammer bans, and permanent deletion. |
| `rust-api/` | **Rust**, Axum 0.8, Tokio, `image`, `geo`, `jsonwebtoken` | Optional high-security gateway providing JWKS JWT verification, IP + user sliding-window rate limiting, Bosnian JMBG/phone PII blocking, exact BiH polygon geofencing, magic-byte photo validation + **EXIF metadata stripping**, and BiH authority webhook + Resend email alerts. |
| `supabase/` | PostgreSQL, RLS, Triggers, Views, Storage | Versioned SQL migrations (`001`–`005`) enforcing server-side anti-spam cooldowns, `banned_users` blocking, RBAC, `status_history` audit trail, citizen `report_confirmations` upvotes, `adresa`/`opcina` metadata, privacy-safe `public_reports` & `public_status_history` views, Realtime replication, and single-use `anon_claim_tokens` transfer RPC. |

## Key Features & Security Highlights

- **Anonymous & Permanent Accounts:** Instant background anonymous sessions so citizens can report right away; registering (`updateUser`) or logging in (via one-time `anon_claim_tokens`) securely carries over all device reports without exposing user IDs publicly.
- **Defense-in-Depth Anti-Spam & Moderation:** 5-minute cooldown + `banned_users` blocking enforced in PostgreSQL triggers and the Rust gateway; hybrid moderation puts anonymous photo reports into the `/admin` moderation queue.
- **Citizen Privacy:** Deterministic Bosnian JMBG (Mod-11 checksum) & phone blocker across Mobile, Web, and Rust; full EXIF GPS/device metadata stripping in `rust-api`; `public_reports` & `public_status_history` omit user and moderator UUIDs.
- **Bento Civic Soft Design & Live Notifications:** Synchronized DaisyUI 5 themes (`bih-light` / `bih-dark`) mirrored by mobile's Soft Sage / Civic Teal / Warm Coral palette, paired with an automatic Notification Sidebar flagging resolved reports (`1`, `2`, `3`…) across both platforms.

## Quick Start

### 1. Supabase Database & Storage Setup
Apply the versioned SQL migrations in [supabase/README.md](supabase/README.md) in order (`001` → `002` → `003` → `004` → `005`) inside your Supabase SQL Editor, enable **Anonymous sign-ins** (and optionally Cloudflare Turnstile), and promote your admin account in `public.user_roles`.

### 2. Mobile App (`mobile/`)
```bash
cd mobile
cp .env.example .env   # Fill in EXPO_PUBLIC_SUPABASE_URL & EXPO_PUBLIC_SUPABASE_ANON_KEY
npm install --ignore-scripts --legacy-peer-deps
npm run typecheck
npm test
npx expo start -c --offline
```

### 3. Web Citizen Portal & Admin Dashboard (`web/`)
```bash
cd web
cp .env.example .env   # Fill in VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY
npm install --ignore-scripts
npm run dev            # Opens http://localhost:5173 (Admin panel at /admin)
```

### 4. Rust Security Gateway & Docker Compose (optional)
```bash
# Run Rust gateway directly
cd rust-api
cp .env.example .env   # Fill in SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY
cargo test
cargo run              # Listens on http://0.0.0.0:8080

# Or run Web + Rust Gateway together via Docker Compose
docker compose up --build
```
Set `EXPO_PUBLIC_API_URL` (mobile) or `VITE_API_URL` (web) to route report submissions and image sanitization through the Rust gateway. Without it, both clients safely fall back to hardened direct Supabase submission.

## Testing & CI
GitHub Actions ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs automated typechecks, unit tests, production builds, `cargo clippy` / `cargo test` / `cargo audit`, dependency audits, and secret hygiene checks on every push and pull request.

## License
MIT License — see [LICENSE](LICENSE).
