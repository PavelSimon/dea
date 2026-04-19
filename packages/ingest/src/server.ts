import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import pg from "pg";
import { buildApp } from "./app.js";
import { PgStore } from "./pg-store.js";
import { runMigrations } from "./migrate.js";

const { Pool } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const PORT = Number(process.env.PORT ?? 4000);
const HOST = process.env.HOST ?? "0.0.0.0";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgres://deos:deos@localhost:5432/deos";
const MIGRATIONS_DIR =
  process.env.MIGRATIONS_DIR ?? resolve(__dirname, "../../../db/migrations");

async function main(): Promise<void> {
  const pool = new Pool({ connectionString: DATABASE_URL });
  const log = (msg: string) => console.log(`[ingest] ${msg}`);

  log(`connecting to ${DATABASE_URL.replace(/:[^:@]+@/, ":***@")}`);
  await waitForDb(pool, log);
  log(`applying migrations from ${MIGRATIONS_DIR}`);
  const applied = await runMigrations(pool, MIGRATIONS_DIR, log);
  log(`migrations complete (${applied.length} newly applied)`);

  const store = new PgStore(pool);
  const app = await buildApp({ store, logger: true });

  const shutdown = async (signal: string) => {
    log(`${signal} received — shutting down`);
    try {
      await app.close();
      await pool.end();
    } catch (err) {
      console.error(err);
    } finally {
      process.exit(0);
    }
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));

  await app.listen({ port: PORT, host: HOST });
  log(`listening on http://${HOST}:${PORT}`);
}

async function waitForDb(
  pool: pg.Pool,
  log: (msg: string) => void,
  attempts = 30,
  delayMs = 1000,
): Promise<void> {
  for (let i = 1; i <= attempts; i++) {
    try {
      await pool.query("SELECT 1");
      return;
    } catch (err) {
      if (i === attempts) throw err;
      log(`db not ready yet (attempt ${i}/${attempts})`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

main().catch((err) => {
  console.error("[ingest] fatal:", err);
  process.exit(1);
});
