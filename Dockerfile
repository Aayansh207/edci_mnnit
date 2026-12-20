FROM node:22-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

FROM base AS dependencies
COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY prisma ./prisma
COPY prisma7.config.ts ./

FROM dependencies AS migrate
COPY scripts/branches.mjs scripts/
USER node
CMD ["npm", "run", "migrate"]

FROM dependencies AS operations
COPY scripts/storage-ops.mjs scripts/
COPY src/lib/storage.js src/lib/errors.js src/lib/
COPY src/modules/resumes/resumes.validation.js src/modules/resumes/
RUN install -d -m 700 -o node -g node /var/lib/edci/files
USER node
ENTRYPOINT ["node", "scripts/storage-ops.mjs"]

FROM dependencies AS builder
COPY . .
ARG NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
# Route collection imports the Prisma singleton. No runtime credentials during build.
RUN test -n "$NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY" && DATABASE_URL=postgresql://localhost/build npm run build

FROM base AS runner
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=builder /app/public ./public
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
RUN install -d -m 700 -o node -g node /var/lib/edci/files
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=8s --start-period=15s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:3000/api/health',{redirect:'error'}).then(async r=>{if(!r.ok||(await r.json()).status!=='healthy')process.exit(1)})"]
CMD ["node", "server.js"]
