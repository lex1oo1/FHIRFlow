# Multi-stage Next.js 15 + Bun Dockerfile (build context: repository root)
FROM oven/bun:1-slim AS deps
WORKDIR /app/frontend

COPY frontend/package.json frontend/bun.lock* ./
RUN bun install --frozen-lockfile

FROM oven/bun:1-slim AS builder
WORKDIR /app/frontend

COPY --from=deps /app/frontend/node_modules ./node_modules
COPY frontend/ ./
# Include product documentation so /docs prerenders and serves docs/PRODUCT_DOCUMENTATION.md
COPY docs/ ../docs/

ENV NEXT_TELEMETRY_DISABLED=1
RUN bun run build

FROM oven/bun:1-slim AS runner
WORKDIR /app/frontend

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000

COPY --from=builder /app/frontend/package.json ./package.json
COPY --from=builder /app/frontend/next.config.ts ./next.config.ts
COPY --from=builder /app/frontend/node_modules ./node_modules
COPY --from=builder /app/frontend/.next ./.next
COPY --from=builder /app/docs ../docs

EXPOSE 3000

CMD ["bun", "./node_modules/.bin/next", "start", "-H", "0.0.0.0", "-p", "3000"]
