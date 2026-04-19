import type { Pool } from "pg";
import type {
  Device,
  LatestReadings,
  MetricName,
  SeriesPoint,
} from "@deos/shared";
import { METRIC_NAMES } from "@deos/shared";
import type { ReadingRow, Store } from "./store.js";

export class PgStore implements Store {
  constructor(private readonly pool: Pool) {}

  async hasDevice(id: string): Promise<boolean> {
    const { rows } = await this.pool.query<{ exists: boolean }>(
      "SELECT EXISTS(SELECT 1 FROM devices WHERE id = $1) AS exists",
      [id],
    );
    return rows[0]?.exists === true;
  }

  async upsertDevice(id: string, name: string): Promise<Device> {
    const { rows } = await this.pool.query<{
      id: string;
      name: string;
      created_at: Date;
    }>(
      `INSERT INTO devices (id, name)
         VALUES ($1, $2)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name
       RETURNING id, name, created_at`,
      [id, name],
    );
    const row = rows[0];
    if (!row) {
      throw new Error(`upsertDevice returned no row for id=${id}`);
    }
    return {
      id: row.id,
      name: row.name,
      createdAt: row.created_at.toISOString(),
    };
  }

  async insertReadings(rows: ReadingRow[]): Promise<number> {
    if (rows.length === 0) return 0;
    const values: unknown[] = [];
    const tuples: string[] = [];
    rows.forEach((r, i) => {
      const base = i * 4;
      tuples.push(`($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4})`);
      values.push(r.deviceId, r.ts.toISOString(), r.metric, r.value);
    });
    const sql =
      "INSERT INTO readings (device_id, ts, metric, value) VALUES " +
      tuples.join(", ");
    const result = await this.pool.query(sql, values);
    return result.rowCount ?? rows.length;
  }

  async listDevices(): Promise<Device[]> {
    const { rows } = await this.pool.query<{
      id: string;
      name: string;
      created_at: Date;
    }>("SELECT id, name, created_at FROM devices ORDER BY created_at ASC");
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      createdAt: r.created_at.toISOString(),
    }));
  }

  async latestPerMetric(deviceId: string): Promise<LatestReadings> {
    const { rows } = await this.pool.query<{
      metric: MetricName;
      ts: Date;
      value: number;
    }>(
      `SELECT DISTINCT ON (metric) metric, ts, value
         FROM readings
        WHERE device_id = $1
        ORDER BY metric, ts DESC`,
      [deviceId],
    );
    const metrics: LatestReadings["metrics"] = {
      power_w: null,
      voltage_v: null,
      current_a: null,
      energy_wh_total: null,
    };
    for (const row of rows) {
      if (METRIC_NAMES.includes(row.metric)) {
        metrics[row.metric] = {
          ts: row.ts.toISOString(),
          value: Number(row.value),
        };
      }
    }
    return { deviceId, metrics };
  }

  async series(
    deviceId: string,
    metric: MetricName,
    since: Date,
  ): Promise<SeriesPoint[]> {
    const { rows } = await this.pool.query<{ ts: Date; value: number }>(
      `SELECT ts, value
         FROM readings
        WHERE device_id = $1 AND metric = $2 AND ts >= $3
        ORDER BY ts ASC`,
      [deviceId, metric, since.toISOString()],
    );
    return rows.map((r) => ({
      ts: r.ts.toISOString(),
      value: Number(r.value),
    }));
  }
}
