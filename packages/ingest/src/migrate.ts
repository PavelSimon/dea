import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import type { Pool } from "pg";

export async function runMigrations(
  pool: Pool,
  migrationsDir: string,
  log: (msg: string) => void = () => {},
): Promise<string[]> {
  if (!existsSync(migrationsDir)) {
    log(`migrations dir not found: ${migrationsDir}`);
    return [];
  }

  await pool.query(
    `CREATE TABLE IF NOT EXISTS _migrations (
       filename   text PRIMARY KEY,
       applied_at timestamptz NOT NULL DEFAULT now()
     )`,
  );

  const files = readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const applied = new Set<string>();
  const { rows } = await pool.query<{ filename: string }>(
    "SELECT filename FROM _migrations",
  );
  for (const row of rows) applied.add(row.filename);

  const newlyApplied: string[] = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = readFileSync(join(migrationsDir, file), "utf8");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query("INSERT INTO _migrations (filename) VALUES ($1)", [
        file,
      ]);
      await client.query("COMMIT");
      log(`applied migration: ${file}`);
      newlyApplied.push(file);
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
  return newlyApplied;
}
