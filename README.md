# deos — renewable-energy telemetry (v0 vertical slice)

[![ci](https://github.com/PavelSimon/dea/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/PavelSimon/dea/actions/workflows/ci.yml)

A minimal end-to-end telemetry stack for renewable-energy devices: a TimescaleDB
hypertable, a Fastify ingest API, a 1 Hz synthetic solar simulator, and a React
dashboard that polls live readings and renders them with Recharts. This is the
v0 vertical slice for [DEA-2](/DEA/issues/DEA-2) — one real device path, four
metrics, no auth, no queues.

For the design and scope boundaries, read the source plan:
[DEA-2 plan](/DEA/issues/DEA-2#document-plan).

## Prerequisites

- Docker + Docker Compose v2 (for Timescale and the built services)
- Node.js 20 (see `.nvmrc`)
- pnpm 9 (`corepack enable && corepack prepare pnpm@9.12.0 --activate`)
- `curl` (used by `make smoke`)

## Quickstart

```bash
# 1. Boot the full stack (db + ingest + simulator + dashboard)
make dev

# 2. Open the dashboard
open http://localhost:5173   # or just visit it in your browser

# 3. A live chart should appear within ~5s. The simulator container
#    starts automatically with `make dev`; if you want to run an extra
#    simulator locally against the containerised ingest, run:
make sim
```

Ports:

- Dashboard: <http://localhost:5173>
- Ingest API: <http://localhost:4000> (health: `/healthz`)
- TimescaleDB: `localhost:5432` (user `deos`, db `deos`)

Tear down:

```bash
make dev-down
```

### LAN access (DEA-37)

The Vite dev server binds to `0.0.0.0:5173` (configured in
`packages/dashboard/vite.config.ts` and the `dev` script), so any device on the
same LAN — e.g. a phone on the same WiFi — can reach it at
`http://<host-lan-ip>:5173`. Find the host IP with `ip -4 addr` (look for the
address on the interface used for your LAN/WiFi).

If you run a host firewall, open the port once:

```bash
sudo ufw allow 5173/tcp comment "DEA dashboard LAN"
```

Scope: **LAN only.** Do not forward port 5173 through the router; this build has
no authentication.

## Environment variables

Copy `.env.example` to `.env` for local (non-docker) runs. Inside docker compose
these are already wired via `docker-compose.yml`.

| Variable              | Who uses it                | Default                                            | Notes                                                    |
| --------------------- | -------------------------- | -------------------------------------------------- | -------------------------------------------------------- |
| `DATABASE_URL`        | ingest                     | `postgres://deos:deos@localhost:5432/deos`         | Inside compose ingest uses `db` as the host.             |
| `INGEST_URL`          | simulator (and `scripts/smoke.sh`) | `http://localhost:4000`                    | URL the simulator POSTs telemetry to.                    |
| `VITE_INGEST_URL`     | dashboard (build-time)     | `http://localhost:4000`                            | Only used if you bypass the Vite `/api` proxy.           |
| `SIMULATOR_DEVICE_ID` | simulator, smoke test      | `11111111-1111-1111-1111-111111111111`             | UUID v4; the device is upserted on simulator boot.       |

Ingest additionally respects `PORT`, `HOST`, and `MIGRATIONS_DIR`. The simulator
additionally respects `SIMULATOR_DEVICE_NAME`, `SIMULATOR_INTERVAL_MS`, and
`SIMULATOR_ENERGY_WH_SEED`.

## Make targets

Run `make` (or `make help`) for the full list. The contracts that matter:

| Target       | What it does                                                                 |
| ------------ | ---------------------------------------------------------------------------- |
| `make dev`   | Build + start db, ingest, simulator, dashboard in docker compose.            |
| `make dev-down` | Stop the full stack.                                                      |
| `make dev-logs` | Tail all service logs.                                                    |
| `make db-up` / `make db-down` / `make db-logs` | TimescaleDB only.                          |
| `make migrate` | Apply every `db/migrations/*.sql` against the running db.                  |
| `make sim`   | Run the simulator against `INGEST_URL` (default `http://localhost:4000`).    |
| `make test`  | Run every package's vitest suite (`pnpm -r test`). Exits non-zero on any failure. |
| `make smoke` | Boot the stack, then assert the ingest series endpoint returns ≥1 reading within 10s. |
| `make clean` | Remove `node_modules` and build artefacts.                                   |

### `make test` contract

`make test` invokes `pnpm -r test`, which runs the `test` script of every
workspace package (`@deos/ingest`, `@deos/simulator`, `@deos/dashboard`, and a
no-op for `@deos/shared`). Each package uses vitest with its own `vitest.config`.
The target exits with a non-zero status on the first failure — suitable for CI.

### `make smoke` contract

`make smoke` runs `scripts/smoke.sh`, which:

1. Ensures the docker compose stack (db + ingest + simulator) is up.
2. Waits up to 60s for ingest `/healthz` to return `{ ok: true }`.
3. Polls `GET /api/v0/devices/$SIMULATOR_DEVICE_ID/series?metric=power_w` for
   up to 10s after healthcheck passes.
4. Asserts at least one point is returned and exits non-zero otherwise.

By default the script leaves the stack running so you can continue using
`make dev`. Set `SMOKE_TEARDOWN=1` to `docker compose down` afterwards
(useful for CI).

## Non-goals for v0

The v0 slice deliberately excludes the following — see
[DEA-2 plan](/DEA/issues/DEA-2#document-plan):

- MQTT transport or any non-HTTP ingest path
- Device authentication / per-device API keys
- Backfill, retention, or continuous aggregates
- Multi-tenant auth on the dashboard
- CI wiring (tracked as a follow-up)

## Done-sign-off checklist

Any DEA issue flipped to `done` must have a **proof-of-done block** in its
closing comment: (1) `pwd` of the workspace checked, (2) `git remote -v` +
`git rev-parse HEAD`, (3) delivering commit hash(es), (4) one listing command
showing the artifact on disk, (5) at least one external observation
(test/curl/`ss`) with its exit status. Reviewers must name the same workspace
and re-run at least one observation before signing off, or request changes
instead. Adopted under [DEA-39](/DEA/issues/DEA-39); full rules and an example
live in [`AGENTS.md`](./AGENTS.md#done-sign-off-checklist).

## Troubleshooting

**`timescaledb` extension missing**: the `timescale/timescaledb:latest-pg16`
image ships the extension but does not auto-create it on arbitrary databases.
`db/migrations/0001_init.sql` runs `CREATE EXTENSION IF NOT EXISTS
timescaledb;`, which the ingest container applies automatically on boot. If you
are pointing at an external Postgres, make sure you ran
`make migrate` against it.

**Port already in use (`5432`, `4000`, `5173`)**: stop whatever's holding the
port or edit the `ports:` block in `docker-compose.yml`. `make dev-down`
releases everything this stack owns.

**`pnpm install` complains about workspace protocol**: make sure you're using
pnpm 9 (`pnpm -v`). Workspace dependencies like `@deos/shared` use
`workspace:*` and only resolve with pnpm's workspace mode
(`pnpm-workspace.yaml` at the repo root).

**Dashboard is blank or spins forever**: check that ingest is healthy —
`curl http://localhost:4000/healthz`. The Vite dev server proxies `/api` to
`INGEST_PROXY_TARGET` (see `packages/dashboard/vite.config.ts`), so the
dashboard container must be able to reach the ingest container by its compose
service name.

**Simulator logs `ECONNREFUSED`**: the ingest is still starting up. The
simulator retries automatically; give it ~5s after `make dev`.

**Schema drift / stale hypertable**: drop the volume and re-migrate:

```bash
make dev-down
docker volume rm deos_deos-db-data
make dev
```

## Layout

```
.
├── db/migrations           # SQL migrations (Timescale hypertable, devices table)
├── docker-compose.yml      # db + ingest + simulator + dashboard
├── Makefile                # one-command surface for dev / test / smoke
├── packages
│   ├── dashboard           # Vite + React + Recharts operator view
│   ├── ingest              # Fastify API: /api/v0/telemetry + reads
│   ├── shared              # metric names, DTOs shared across packages
│   └── simulator           # 1 Hz synthetic solar device
├── pnpm-workspace.yaml
└── scripts
    └── smoke.sh            # end-to-end smoke test (powers `make smoke`)
```
