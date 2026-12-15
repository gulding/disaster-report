# Stage 1: Build release binary
FROM rust:1.85-bookworm AS builder
WORKDIR /app

COPY Cargo.toml ./
# Pre-build dependency layer
RUN mkdir -p src && touch src/lib.rs && echo "fn main() {}" > src/main.rs && cargo build --release && rm -rf src

COPY src ./src
RUN touch src/lib.rs src/main.rs && cargo build --release

# Stage 2: Minimal non-root runtime image
FROM debian:bookworm-slim AS runtime
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 10001 --no-create-home appuser

WORKDIR /app
COPY --from=builder /app/target/release/prijavi-problem-bih-api /usr/local/bin/prijavi-problem-bih-api

USER appuser
EXPOSE 8080
ENV RUST_LOG=info

CMD ["/usr/local/bin/prijavi-problem-bih-api"]
