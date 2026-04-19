import type {
  Device,
  LatestReadings,
  MetricName,
  SeriesPoint,
} from "@deos/shared";
import { METRIC_NAMES } from "@deos/shared";

export interface ReadingRow {
  deviceId: string;
  ts: Date;
  metric: MetricName;
  value: number;
}

export interface Store {
  hasDevice(id: string): Promise<boolean>;
  insertReadings(rows: ReadingRow[]): Promise<number>;
  listDevices(): Promise<Device[]>;
  latestPerMetric(deviceId: string): Promise<LatestReadings>;
  series(
    deviceId: string,
    metric: MetricName,
    since: Date,
  ): Promise<SeriesPoint[]>;
}

interface InMemoryDevice {
  id: string;
  name: string;
  createdAt: Date;
}

export class InMemoryStore implements Store {
  private readonly devices = new Map<string, InMemoryDevice>();
  private readonly readings: ReadingRow[] = [];

  upsertDevice(id: string, name: string, createdAt = new Date()): void {
    const existing = this.devices.get(id);
    this.devices.set(id, {
      id,
      name,
      createdAt: existing?.createdAt ?? createdAt,
    });
  }

  async hasDevice(id: string): Promise<boolean> {
    return this.devices.has(id);
  }

  async insertReadings(rows: ReadingRow[]): Promise<number> {
    for (const row of rows) this.readings.push({ ...row });
    return rows.length;
  }

  async listDevices(): Promise<Device[]> {
    return [...this.devices.values()]
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((d) => ({
        id: d.id,
        name: d.name,
        createdAt: d.createdAt.toISOString(),
      }));
  }

  async latestPerMetric(deviceId: string): Promise<LatestReadings> {
    const metrics: LatestReadings["metrics"] = {
      power_w: null,
      voltage_v: null,
      current_a: null,
      energy_wh_total: null,
    };
    for (const metric of METRIC_NAMES) {
      const latest = this.readings
        .filter((r) => r.deviceId === deviceId && r.metric === metric)
        .sort((a, b) => b.ts.getTime() - a.ts.getTime())[0];
      if (latest) {
        metrics[metric] = { ts: latest.ts.toISOString(), value: latest.value };
      }
    }
    return { deviceId, metrics };
  }

  async series(
    deviceId: string,
    metric: MetricName,
    since: Date,
  ): Promise<SeriesPoint[]> {
    return this.readings
      .filter(
        (r) =>
          r.deviceId === deviceId &&
          r.metric === metric &&
          r.ts.getTime() >= since.getTime(),
      )
      .sort((a, b) => a.ts.getTime() - b.ts.getTime())
      .map((r) => ({ ts: r.ts.toISOString(), value: r.value }));
  }
}
