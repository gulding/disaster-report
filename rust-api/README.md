# Prijavi Problem BiH — Rust Security Gateway (`rust-api`)

Memory-safe **Axum + Tokio** security gateway sitting between mobile/web clients and Supabase for high-trust operations:

- **JWT Verification:** Cryptographically validates Supabase JWTs via JWKS (ES256/RS256) or optional HS256 secret.
- **Dual Rate Limiting:** Sliding-window limits per IP address and per authenticated/anonymous `user_id`.
- **Exact BiH Geofencing:** Verifies report coordinates against Bosnia & Herzegovina's border polygon using `geo` (rejects neighboring cities like Split, Dubrovnik, and Nikšić that fall inside a simple bounding box).
- **Zero-Trust Image Sanitization:** Inspects magic bytes (blocks renamed scripts/HTML/SVG), enforces 5 MB & 4096×4096 decompression-bomb limits, resizes oversized images, **strips all EXIF GPS/device metadata**, and re-encodes to clean JPEG before uploading to Supabase Storage.
- **Institution Notification Dispatcher:** Routes reports to the responsible BiH authority and dispatches optional webhooks for high/critical emergencies.

## Running Locally

```bash
cp .env.example .env
# Fill in SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
cargo run
```

## Running Tests & Lints

```bash
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
```

## Running with Docker

```bash
docker build -t prijavi-problem-bih-api .
docker run --rm -p 8080:8080 --env-file .env prijavi-problem-bih-api
```
