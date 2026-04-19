import type { MetricSample } from "@deos/shared";

export interface UpsertDeviceRequest {
  id: string;
  name: string;
}

export interface TelemetryPost {
  deviceId: string;
  ts: string;
  readings: MetricSample[];
}

export class IngestClient {
  constructor(private readonly baseUrl: string) {}

  async upsertDevice(req: UpsertDeviceRequest): Promise<void> {
    const res = await fetch(new URL("/api/v0/devices", this.baseUrl), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(req),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(
        `upsertDevice failed: ${res.status} ${res.statusText} ${body}`,
      );
    }
  }

  async postTelemetry(body: TelemetryPost): Promise<void> {
    const res = await fetch(new URL("/api/v0/telemetry", this.baseUrl), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(
        `postTelemetry failed: ${res.status} ${res.statusText} ${text}`,
      );
    }
  }
}
