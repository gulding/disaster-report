# Prijavi Problem BiH

**Prijavi Problem BiH** is a full-stack civic reporting platform for citizens of Bosnia and Herzegovina to report local infrastructure issues and natural disasters (potholes, fires, floods, earthquakes, landslides, infrastructure damage) with defense-in-depth security, anonymous-to-account session migration, media sanitization, and municipal moderation.

## Architecture

| Directory | Stack | Purpose |
| :--- | :--- | :--- |
| `mobile/` | React Native 0.88, Expo SDK 58, Expo Router 58, TypeScript | Citizen mobile app (Android/iOS) with GPS pin picker, camera/gallery uploads, interactive BiH map, Dark/Light/System themes, and anonymous session support. |
| `web/` | React 19, Vite 6, TypeScript, **Tailwind CSS v4 + DaisyUI 5**, Leaflet | Public BiH map & statistics portal, web report submission form, and protected **Admin & Moderation Dashboard** (`/admin`). |
| `rust-api/` | **Rust**, Axum 0.8, Tokio, `image`, `geo`, `jsonwebtoken` | Optional high-security gateway providing JWKS JWT verification, IP + user sliding-window rate limiting, exact BiH polygon geofencing, magic-byte photo validation + **EXIF metadata stripping**, and BiH authority alert dispatch. |
| `supabase/` | PostgreSQL, RLS, Triggers, Storage | Versioned SQL migrations (`001`–`003`) enforcing server-side anti-spam cooldowns, RBAC, `status_history` audit trail, privacy-safe `public_reports` view, and single-use `anon_claim_tokens` transfer RPC. |

## Key Features & Security Highlights

- **Anonymous & Permanent Accounts:** Instant background anonymous sessions so citizens can report right away; registering (`updateUser`) or logging in (via one-time `anon_claim_tokens`) securely carries over all device reports without exposing user IDs publicly.
- **Defense-in-Depth Anti-Spam:** 5-minute cooldown enforced both in PostgreSQL triggers and in the Rust gateway's IP + user sliding-window rate limiter.
- **Privacy & Photo Safety:** Strict 5 MB JPG/PNG/WebP limits, user-scoped storage paths, and full EXIF metadata stripping + decompression-bomb limits in `rust-api`.
- **Hybrid Moderation & Audit Trail:** Anonymous reports containing photos enter a moderation queue reviewed in the DaisyUI `/admin` dashboard; every status transition (`Novo → U obradi → Riješeno`) is recorded in `status_history`.
- **Synchronized Design System:** Custom DaisyUI 5 themes (`bih-light` / `bih-dark`) mirrored directly by the mobile app's Emerald/Mint color tokens.

## Quick Start

### 1. Supabase Database & Storage Setup
Apply the versioned SQL migrations in [supabase/README.md](supabase/README.md) in order (`001` → `002` → `003`) inside your Supabase SQL Editor, enable **Anonymous sign-ins** (and optionally Cloudflare Turnstile), and promote your admin account in `public.user_roles`.

### 2. Mobile App (`mobile/`)
```bash
cd mobile
cp .env.example .env   # Fill in EXPO_PUBLIC_SUPABASE_URL & EXPO_PUBLIC_SUPABASE_ANON_KEY
npm install --ignore-scripts --legacy-peer-deps
npm run typecheck
npm test
npx expo start
```

### 3. Web Citizen Portal & Admin Dashboard (`web/`)
```bash
cd web
cp .env.example .env   # Fill in VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY
npm install --ignore-scripts
npm run dev            # Opens http://localhost:5173 (Admin panel at /admin)
```

### 4. Rust Security Gateway (`rust-api/`, optional)
```bash
cd rust-api
cp .env.example .env   # Fill in SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY
cargo test
cargo run              # Listens on http://0.0.0.0:8080
```
Once running, set `EXPO_PUBLIC_API_URL` (mobile) or `VITE_API_URL` (web) to route report submissions and image sanitization through the Rust gateway. Without it, both clients safely fall back to hardened direct Supabase submission.

## Testing & CI
GitHub Actions ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs automated typechecks, unit tests, production builds, `cargo fmt` / `cargo clippy` / `cargo test`, dependency audits, and secret hygiene checks on every push and pull request.

## License
MIT License — see [LICENSE](LICENSE).
