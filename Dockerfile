FROM node:22-slim

WORKDIR /app

# Install locked dependencies (esbuild + ws are currently transitive deps used by dev-local.mjs at startup)
COPY package.json package-lock.json ./
RUN npm ci && npm cache clean --force

# Copy only runtime source, static assets, and standalone Node host scripts
COPY src ./src
COPY public ./public
COPY scripts/dev-local.mjs scripts/node-sqlite-store.mjs ./scripts/

# Persistent SQLite volume owned by non-root `node` user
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
