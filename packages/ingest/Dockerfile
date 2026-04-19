FROM node:20-alpine
WORKDIR /app
RUN corepack enable
ENV NODE_ENV=production

COPY pnpm-workspace.yaml package.json ./
COPY tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/ingest/package.json packages/ingest/
RUN pnpm install --filter @deos/ingest... --frozen-lockfile=false --prod=false

COPY packages/shared packages/shared
COPY packages/ingest packages/ingest
COPY db/migrations /app/db/migrations

ENV PORT=4000
ENV HOST=0.0.0.0
ENV MIGRATIONS_DIR=/app/db/migrations
EXPOSE 4000

WORKDIR /app/packages/ingest
CMD ["pnpm", "exec", "tsx", "src/server.ts"]
