# syntax=docker/dockerfile:1.7
# ==============================================================================
# ELEMENTA Production — Đội ngũ DNT — Multi-Stage Production Container (Rust Axum + WASM + SPA)
# Targets Render Docker deployment (single-port static SPA + REST API + WS Hub)
# ==============================================================================

# ------------------------------------------------------------------------------
# Stage 1: Build Rust WASM Core (`elementa-wasm` -> `src/wasm/pkg`)
# ------------------------------------------------------------------------------
FROM rust:1-bookworm AS wasm-builder

WORKDIR /app

RUN rustup target add wasm32-unknown-unknown \
    && curl -fsSL https://rustwasm.github.io/wasm-pack/installer/init.sh | sh

COPY Cargo.toml Cargo.lock ./
COPY crates ./crates

RUN wasm-pack build crates/elementa-wasm --target web --release --out-dir ../../src/wasm/pkg \
    && rm -f src/wasm/pkg/.gitignore

# ------------------------------------------------------------------------------
# Stage 2: Build TypeScript Strict + Vite Production SPA (`/app/dist`)
# ------------------------------------------------------------------------------
FROM node:22-bookworm-slim AS frontend-builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY index.html tsconfig.json vite.config.ts tailwind.config.js postcss.config.js ./
COPY public ./public
COPY src ./src
COPY --from=wasm-builder /app/src/wasm/pkg ./src/wasm/pkg

RUN npx tsc --noEmit && npm run build

# ------------------------------------------------------------------------------
# Stage 3: Build Release Rust Axum Production Server (`/app/elementa-server`)
# ------------------------------------------------------------------------------
FROM rust:1-bookworm AS server-builder

WORKDIR /app

COPY Cargo.toml Cargo.lock ./
COPY crates ./crates

RUN cargo build --release --bin elementa-server

# ------------------------------------------------------------------------------
# Stage 4: Minimal Hardened Non-Root Runtime (`debian:bookworm-slim`)
# ------------------------------------------------------------------------------
FROM debian:bookworm-slim AS runtime

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system elementa \
    && useradd --system --gid elementa --home-dir /app --shell /usr/sbin/nologin elementa

WORKDIR /app

COPY --from=server-builder --chown=elementa:elementa /app/target/release/elementa-server /app/elementa-server
COPY --from=frontend-builder --chown=elementa:elementa /app/dist /app/dist

ENV PORT=8080 \
    STATIC_DIR=/app/dist \
    RUST_LOG=info

EXPOSE 8080

USER elementa

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD curl -fsS "http://127.0.0.1:${PORT}/healthz" || exit 1

CMD ["/app/elementa-server"]
