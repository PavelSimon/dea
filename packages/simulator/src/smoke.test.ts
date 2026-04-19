import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import type { AddressInfo } from "node:net";
import { METRIC_NAMES, isMetricName } from "@deos/shared";
import { run, DEFAULT_DEVICE_ID, DEFAULT_DEVICE_NAME } from "./index.js";

interface CapturedReading {
  deviceId: string;
  ts: string;
  readings: { metric: string; value: number }[];
}

describe("simulator smoke", () => {
  let app: FastifyInstance;
  let url: string;
  let deviceUpserts: { id: string; name: string }[];
  let readings: CapturedReading[];

  beforeEach(async () => {
    deviceUpserts = [];
    readings = [];
    app = Fastify({ logger: false });
    app.post("/api/v0/devices", async (req, reply) => {
      const body = req.body as { id: string; name: string };
      deviceUpserts.push(body);
      return reply.code(200).send({
        device: {
          id: body.id,
          name: body.name,
          createdAt: new Date().toISOString(),
        },
      });
    });
    app.post("/api/v0/telemetry", async (req, reply) => {
      const body = req.body as CapturedReading;
      readings.push(body);
      return reply.code(202).send({ stored: body.readings.length });
    });
    await app.listen({ host: "127.0.0.1", port: 0 });
    const addr = app.server.address() as AddressInfo;
    url = `http://127.0.0.1:${addr.port}`;
  });

  afterEach(async () => {
    await app.close();
  });

  it("upserts the device once and posts ≥2 telemetry payloads over ~3s", async () => {
    const controller = new AbortController();
    const intervalMs = 200;
    const runPromise = run({
      config: {
        ingestUrl: url,
        deviceId: DEFAULT_DEVICE_ID,
        deviceName: DEFAULT_DEVICE_NAME,
        sampleIntervalMs: intervalMs,
        seedEnergyWh: 0,
      },
      stopSignal: controller.signal,
      log: () => {},
    });
    setTimeout(() => controller.abort(), 700);
    await runPromise;

    expect(deviceUpserts).toHaveLength(1);
    expect(deviceUpserts[0]).toEqual({
      id: DEFAULT_DEVICE_ID,
      name: DEFAULT_DEVICE_NAME,
    });

    expect(readings.length).toBeGreaterThanOrEqual(2);
    for (const r of readings) {
      expect(r.deviceId).toBe(DEFAULT_DEVICE_ID);
      expect(typeof r.ts).toBe("string");
      expect(Number.isFinite(new Date(r.ts).getTime())).toBe(true);
      expect(r.readings.length).toBe(METRIC_NAMES.length);
      for (const reading of r.readings) {
        expect(isMetricName(reading.metric)).toBe(true);
        expect(Number.isFinite(reading.value)).toBe(true);
      }
      const metrics = new Set(r.readings.map((x) => x.metric));
      for (const m of METRIC_NAMES) expect(metrics.has(m)).toBe(true);
    }
  });
});
