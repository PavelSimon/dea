FROM node:20-alpine
WORKDIR /app
RUN corepack enable
ENV NODE_ENV=production

COPY pnpm-workspace.yaml package.json ./
COPY tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/simulator/package.json packages/simulator/
RUN pnpm install --filter @deos/simulator... --frozen-lockfile=false --prod=false

COPY packages/shared packages/shared
COPY packages/simulator packages/simulator

ENV INGEST_URL=http://ingest:4000
ENV SIMULATOR_DEVICE_ID=11111111-1111-1111-1111-111111111111
ENV SIMULATOR_DEVICE_NAME="Rooftop simulator #1"
ENV SIMULATOR_INTERVAL_MS=1000

WORKDIR /app/packages/simulator
CMD ["pnpm", "exec", "tsx", "src/index.ts"]
