import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { isMetricName, METRIC_NAMES } from "@deos/shared";
import type { MetricName } from "@deos/shared";
import type { ReadingRow, Store } from "./store.js";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PAST_TOLERANCE_MS = 24 * 60 * 60 * 1000;
const FUTURE_TOLERANCE_MS = 60 * 1000;

export interface BuildAppOptions {
  store: Store;
  logger?: boolean;
}

export async function buildApp(
  opts: BuildAppOptions,
): Promise<FastifyInstance> {
  const app = Fastify({ logger: opts.logger ?? false });
  const { store } = opts;

  await app.register(cors, { origin: true });

  app.get("/healthz", async () => ({ ok: true }));

  app.post("/api/v0/telemetry", async (request, reply) => {
    const body = request.body as unknown;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return reply.code(400).send({ error: "bad_value" });
    }
    const {
      deviceId,
      ts,
      readings,
    } = body as {
      deviceId?: unknown;
      ts?: unknown;
      readings?: unknown;
    };

    if (typeof deviceId !== "string" || !UUID_RE.test(deviceId)) {
      return reply.code(400).send({ error: "unknown_device" });
    }
    if (!Array.isArray(readings) || readings.length === 0) {
      return reply.code(400).send({ error: "bad_value" });
    }

    const rows: Omit<ReadingRow, "ts">[] = [];
    for (const entry of readings) {
      if (!entry || typeof entry !== "object") {
        return reply.code(400).send({ error: "bad_value" });
      }
      const { metric, value } = entry as {
        metric?: unknown;
        value?: unknown;
      };
      if (typeof metric !== "string" || !isMetricName(metric)) {
        return reply.code(400).send({ error: "bad_metric" });
      }
      if (typeof value !== "number" || !Number.isFinite(value)) {
        return reply.code(400).send({ error: "bad_value" });
      }
      rows.push({ deviceId, metric, value });
    }

    let tsDate: Date;
    if (ts === undefined || ts === null) {
      tsDate = new Date();
    } else if (typeof ts !== "string") {
      return reply.code(400).send({ error: "bad_timestamp" });
    } else {
      const parsed = new Date(ts);
      if (Number.isNaN(parsed.getTime())) {
        return reply.code(400).send({ error: "bad_timestamp" });
      }
      tsDate = parsed;
    }
    const now = Date.now();
    const diff = tsDate.getTime() - now;
    if (diff > FUTURE_TOLERANCE_MS || diff < -PAST_TOLERANCE_MS) {
      return reply.code(400).send({ error: "bad_timestamp" });
    }

    if (!(await store.hasDevice(deviceId))) {
      return reply.code(400).send({ error: "unknown_device" });
    }

    const stamped: ReadingRow[] = rows.map((r) => ({ ...r, ts: tsDate }));
    const stored = await store.insertReadings(stamped);
    return reply.code(202).send({ stored });
  });

  app.get("/api/v0/devices", async () => {
    const devices = await store.listDevices();
    return { devices };
  });

  app.post("/api/v0/devices", async (request, reply) => {
    const body = request.body as unknown;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return reply.code(400).send({ error: "bad_value" });
    }
    const { id, name } = body as { id?: unknown; name?: unknown };
    if (typeof id !== "string" || !UUID_RE.test(id)) {
      return reply.code(400).send({ error: "bad_device_id" });
    }
    if (typeof name !== "string" || name.length === 0 || name.length > 200) {
      return reply.code(400).send({ error: "bad_name" });
    }
    const device = await store.upsertDevice(id, name);
    return reply.code(200).send({ device });
  });

  app.get<{ Params: { id: string } }>(
    "/api/v0/devices/:id/latest",
    async (request, reply) => {
      const { id } = request.params;
      if (!UUID_RE.test(id)) {
        return reply.code(400).send({ error: "unknown_device" });
      }
      if (!(await store.hasDevice(id))) {
        return reply.code(404).send({ error: "unknown_device" });
      }
      return store.latestPerMetric(id);
    },
  );

  app.get<{
    Params: { id: string };
    Querystring: { metric?: string; since?: string };
  }>("/api/v0/devices/:id/series", async (request, reply) => {
    const { id } = request.params;
    const { metric, since } = request.query;

    if (!UUID_RE.test(id)) {
      return reply.code(400).send({ error: "unknown_device" });
    }
    if (typeof metric !== "string" || !isMetricName(metric)) {
      return reply.code(400).send({
        error: "bad_metric",
        allowed: METRIC_NAMES,
      });
    }

    let sinceDate: Date;
    if (since === undefined || since === "") {
      sinceDate = new Date(Date.now() - 5 * 60 * 1000);
    } else {
      const parsed = new Date(since);
      if (Number.isNaN(parsed.getTime())) {
        return reply.code(400).send({ error: "bad_timestamp" });
      }
      sinceDate = parsed;
    }

    if (!(await store.hasDevice(id))) {
      return reply.code(404).send({ error: "unknown_device" });
    }

    const points = await store.series(id, metric as MetricName, sinceDate);
    return { deviceId: id, metric, since: sinceDate.toISOString(), points };
  });

  return app;
}
