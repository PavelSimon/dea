FROM node:20-alpine
WORKDIR /app
RUN corepack enable

COPY pnpm-workspace.yaml package.json ./
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY packages/dashboard packages/dashboard
# Install after full source copy so pnpm's per-package symlinks and the
# hoisted .pnpm store resolve to the same peer-dep key. (Installing against
# only the package.json stubs first caused a broken vite symlink in the
# virtual store.)
RUN pnpm install --filter @deos/dashboard... --frozen-lockfile=false

ENV HOST=0.0.0.0
EXPOSE 5173

WORKDIR /app
CMD ["pnpm", "--filter", "@deos/dashboard", "dev"]
