# ---- Stage 1: Bundle standalone Node 22 host (drops wrangler/vitest/typescript/esbuild from final image) ----
FROM node:22-slim AS builder
WORKDIR /build

COPY package.json package-lock.json ./
RUN npm ci

COPY src ./src
COPY scripts/dev-local.mjs scripts/node-sqlite-store.mjs ./scripts/

RUN node -e "import('esbuild').then(async ({ build }) => { \
  await build({ \
    stdin: { contents: 'export { createStandaloneHost } from \"./src/runtime/standalone-host.ts\"; export { normalizeCellId } from \"./src/runtime/routing.ts\";', resolveDir: '/build', loader: 'ts' }, \
    bundle: true, format: 'esm', platform: 'node', target: 'node22', outfile: '/build/dist/standalone-host.mjs' \
  }); \
  await build({ \
    entryPoints: ['/build/src/runtime/sqlite-store.ts'], \
    bundle: true, format: 'esm', platform: 'node', target: 'node22', outfile: '/build/dist/sqlite-store.mjs' \
  }); \
})"

# ---- Stage 2: Minimal runtime image with full HTTP + WebSocket parity ----
FROM node:22-slim
WORKDIR /app

COPY --from=builder /build/dist/standalone-host.mjs ./dist/standalone-host.mjs
COPY --from=builder /build/dist/sqlite-store.mjs ./dist/sqlite-store.mjs
COPY --from=builder /build/node_modules/ws ./node_modules/ws
COPY public ./public
COPY scripts/dev-local.mjs scripts/node-sqlite-store.mjs ./scripts/
COPY package.json ./package.json

RUN mkdir -p /data && chown -R node:node /data /app
VOLUME ["/data"]

# Safe fail-closed defaults for self-hosted / container / Fly / VPS deployments
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8787 \
    TLAYEN_DATA_DIR=/data \
    TRUST_PROXY=0 \
    MAIL_SANDBOX_RETURN_OTP=0

USER node
EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8787) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "scripts/dev-local.mjs"]
