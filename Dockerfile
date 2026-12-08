FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

FROM base AS dependencies
COPY package.json package-lock.json ./
RUN npm ci

FROM dependencies AS builder
COPY . .
RUN mkdir -p public && npm run build

FROM builder AS migrator
CMD ["npm", "run", "db:deploy"]

FROM node:22-alpine AS sandbox-runner
RUN apk add --no-cache docker-cli
WORKDIR /runner
COPY scripts/isolated-code-runner.mjs ./isolated-code-runner.mjs
ENV NODE_ENV=production RUNNER_HOST=0.0.0.0 RUNNER_PORT=8080
EXPOSE 8080
CMD ["node", "isolated-code-runner.mjs"]

FROM base AS runner
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
RUN addgroup -S nodejs && adduser -S nextjs -G nodejs
WORKDIR /app
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/src/generated/prisma ./src/generated/prisma
USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
