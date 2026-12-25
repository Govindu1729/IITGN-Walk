# syntax=docker/dockerfile:1
# IITGN Walk — multi-stage container.
# Build stage: Bun + Next.js (standalone output). Runtime: minimal Node.
#
# Build:   docker build -t iitgn-walk .
# Run:     docker compose up --build   (recommended; includes Postgres)

# ---------------------------------------------------------------------------
# Stage 1: dependencies + Next.js build (Bun toolchain)
# ---------------------------------------------------------------------------
FROM oven/bun:1-alpine AS builder
WORKDIR /app

# Install deps first for layer caching.
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# Full source.
COPY . .

# Generate Prisma client + build. The standalone output bundles the server,
# public assets, and traced node_modules (incl. the Prisma query engine).
ENV NEXT_TELEMETRY_DISABLED=1
RUN bunx prisma generate && bun run build

# ---------------------------------------------------------------------------
# Stage 2: standalone Prisma CLI (schema push at boot)
# ---------------------------------------------------------------------------
FROM node:22-alpine AS prismacli
RUN npm install --prefix /cli prisma@6.11.1 --no-audit --no-fund

# ---------------------------------------------------------------------------
# Stage 3: minimal runtime
# ---------------------------------------------------------------------------
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# Non-root user for the app server.
RUN addgroup -S nextjs && adduser -S nextjs -G nextjs

# Standalone server + assets.
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# Schema push at boot (idempotent; the app also self-seeds campus data on
# first request via ensureSeeded()).
COPY --from=builder /app/prisma ./prisma
COPY --from=prismacli /cli/node_modules /opt/prisma-cli/node_modules
COPY <<'EOF' /usr/local/bin/docker-entrypoint.sh
#!/bin/sh
set -e
if [ -n "$DATABASE_URL" ]; then
  echo "[entrypoint] pushing Prisma schema…"
  node /opt/prisma-cli/node_modules/prisma/build/index.js db push \
    --schema=/app/prisma/schema.prisma --skip-generate --accept-data-loss || \
    echo "[entrypoint] schema push failed (continuing; app retries at runtime)"
fi
exec node server.js
EOF
RUN chmod +x /usr/local/bin/docker-entrypoint.sh && chown -R nextjs:nextjs /app

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
