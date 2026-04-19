import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { InMemoryStore } from "./store.js";

const DEVICE_ID = "11111111-1111-1111-1111-111111111111";
const OTHER_DEVICE_ID = "22222222-2222-2222-2222-222222222222";

describe("ingest service", () => {
  let app: FastifyInstance;
  let store: InMemoryStore;

  beforeEach(async () => {
    store = new InMemoryStore();
    await store.upsertDevice(DEVICE_ID, "sim-inverter-1");
    app = await buildApp({ store });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  describe("POST /api/v0/telemetry", () => {
    it("stores multiple readings on happy path (202)", async () => {
      const res = await request(app.server)
        .post("/api/v0/telemetry")
        .send({
          deviceId: DEVICE_ID,
          ts: new Date().toISOString(),
          readings: [
            { metric: "power_w", value: 342.1 },
            { metric: "voltage_v", value: 237.4 },
            { metric: "current_a", value: 1.44 },
          ],
        });
      expect(res.status).toBe(202);
      expect(res.body).toEqual({ stored: 3 });

      const series = await store.series(
        DEVICE_ID,
        "power_w",
        new Date(Date.now() - 60_000),
      );
      expect(series).toHaveLength(1);
      expect(series[0]!.value).toBe(342.1);
    });

    it("rejects unknown device with 400 unknown_device and no row", async () => {
      const res = await request(app.server)
        .post("/api/v0/telemetry")
        .send({
          deviceId: OTHER_DEVICE_ID,
          readings: [{ metric: "power_w", value: 10 }],
        });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: "unknown_device" });

      const series = await store.series(
        OTHER_DEVICE_ID,
        "power_w",
        new Date(0),
      );
      expect(series).toHaveLength(0);
    });

    it("rejects bad metric with 400 bad_metric", async () => {
      const res = await request(app.server)
        .post("/api/v0/telemetry")
        .send({
          deviceId: DEVICE_ID,
          readings: [{ metric: "watt_hour", value: 1 }],
        });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: "bad_metric" });
    });

    it("rejects timestamp 1h in the future with 400 bad_timestamp", async () => {
      const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      const res = await request(app.server)
        .post("/api/v0/telemetry")
        .send({
          deviceId: DEVICE_ID,
          ts: future,
          readings: [{ metric: "power_w", value: 10 }],
        });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: "bad_timestamp" });
    });

    it("rejects non-finite value with 400 bad_value", async () => {
      const res = await request(app.server)
        .post("/api/v0/telemetry")
        .send({
          deviceId: DEVICE_ID,
          readings: [{ metric: "power_w", value: null }],
        });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: "bad_value" });
    });

    it("accepts missing ts and server-fills it", async () => {
      const before = Date.now();
      const res = await request(app.server)
        .post("/api/v0/telemetry")
        .send({
          deviceId: DEVICE_ID,
          readings: [{ metric: "power_w", value: 10 }],
        });
      expect(res.status).toBe(202);
      const latest = await store.latestPerMetric(DEVICE_ID);
      expect(latest.metrics.power_w).not.toBeNull();
      const ts = new Date(latest.metrics.power_w!.ts).getTime();
      expect(ts).toBeGreaterThanOrEqual(before);
      expect(ts).toBeLessThanOrEqual(Date.now());
    });
  });

  describe("GET /api/v0/devices", () => {
    it("returns seeded devices", async () => {
      const res = await request(app.server).get("/api/v0/devices");
      expect(res.status).toBe(200);
      expect(res.body.devices).toHaveLength(1);
      expect(res.body.devices[0].id).toBe(DEVICE_ID);
      expect(res.body.devices[0].name).toBe("sim-inverter-1");
    });
  });

  describe("POST /api/v0/devices", () => {
    it("creates a new device on first call (200)", async () => {
      const res = await request(app.server)
        .post("/api/v0/devices")
        .send({ id: OTHER_DEVICE_ID, name: "Rooftop simulator #2" });
      expect(res.status).toBe(200);
      expect(res.body.device.id).toBe(OTHER_DEVICE_ID);
      expect(res.body.device.name).toBe("Rooftop simulator #2");
      expect(await store.hasDevice(OTHER_DEVICE_ID)).toBe(true);
    });

    it("is idempotent — repeated calls preserve createdAt", async () => {
      const first = await request(app.server)
        .post("/api/v0/devices")
        .send({ id: OTHER_DEVICE_ID, name: "Rooftop simulator #2" });
      const second = await request(app.server)
        .post("/api/v0/devices")
        .send({ id: OTHER_DEVICE_ID, name: "Rooftop simulator #2" });
      expect(first.status).toBe(200);
      expect(second.status).toBe(200);
      expect(second.body.device.createdAt).toBe(first.body.device.createdAt);
    });

    it("rejects bad uuid with 400 bad_device_id", async () => {
      const res = await request(app.server)
        .post("/api/v0/devices")
        .send({ id: "not-a-uuid", name: "x" });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: "bad_device_id" });
    });

    it("rejects empty name with 400 bad_name", async () => {
      const res = await request(app.server)
        .post("/api/v0/devices")
        .send({ id: OTHER_DEVICE_ID, name: "" });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: "bad_name" });
    });
  });

  describe("GET /api/v0/devices/:id/latest", () => {
    it("returns latest value per metric", async () => {
      const t1 = new Date(Date.now() - 2000).toISOString();
      const t2 = new Date().toISOString();
      await request(app.server).post("/api/v0/telemetry").send({
        deviceId: DEVICE_ID,
        ts: t1,
        readings: [{ metric: "power_w", value: 100 }],
      });
      await request(app.server).post("/api/v0/telemetry").send({
        deviceId: DEVICE_ID,
        ts: t2,
        readings: [{ metric: "power_w", value: 250 }],
      });

      const res = await request(app.server).get(
        `/api/v0/devices/${DEVICE_ID}/latest`,
      );
      expect(res.status).toBe(200);
      expect(res.body.deviceId).toBe(DEVICE_ID);
      expect(res.body.metrics.power_w.value).toBe(250);
    });

    it("returns 404 for unknown device", async () => {
      const res = await request(app.server).get(
        `/api/v0/devices/${OTHER_DEVICE_ID}/latest`,
      );
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: "unknown_device" });
    });
  });

  describe("GET /api/v0/devices/:id/series", () => {
    it("returns seeded points in chronological order", async () => {
      const base = Date.now() - 10_000;
      for (let i = 0; i < 5; i++) {
        await request(app.server)
          .post("/api/v0/telemetry")
          .send({
            deviceId: DEVICE_ID,
            ts: new Date(base + i * 1000).toISOString(),
            readings: [{ metric: "power_w", value: 100 + i }],
          });
      }
      const since = new Date(base - 1000).toISOString();
      const res = await request(app.server)
        .get(`/api/v0/devices/${DEVICE_ID}/series`)
        .query({ metric: "power_w", since });

      expect(res.status).toBe(200);
      expect(res.body.points).toHaveLength(5);
      for (let i = 0; i < 5; i++) {
        expect(res.body.points[i].value).toBe(100 + i);
      }
      const timestamps = res.body.points.map((p: { ts: string }) =>
        new Date(p.ts).getTime(),
      );
      const sorted = [...timestamps].sort((a, b) => a - b);
      expect(timestamps).toEqual(sorted);
    });

    it("rejects series without a metric (400 bad_metric)", async () => {
      const res = await request(app.server).get(
        `/api/v0/devices/${DEVICE_ID}/series`,
      );
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("bad_metric");
    });
  });
});
