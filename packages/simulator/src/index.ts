import { IngestClient } from "./client.js";
import {
  createState,
  sample,
  toMetricSamples,
  type GeneratorState,
  type Sample,
} from "./generator.js";

export interface SimulatorConfig {
  ingestUrl: string;
  deviceId: string;
  deviceName: string;
  sampleIntervalMs: number;
  seedEnergyWh: number;
}

export const DEFAULT_DEVICE_ID = "11111111-1111-1111-1111-111111111111";
export const DEFAULT_DEVICE_NAME = "Rooftop simulator #1";

export function configFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): SimulatorConfig {
  const deviceId = env.SIMULATOR_DEVICE_ID ?? DEFAULT_DEVICE_ID;
  const seed = env.SIMULATOR_ENERGY_WH_SEED
    ? Number(env.SIMULATOR_ENERGY_WH_SEED)
    : 0;
  return {
    ingestUrl: env.INGEST_URL ?? "http://localhost:4000",
    deviceId,
    deviceName: env.SIMULATOR_DEVICE_NAME ?? DEFAULT_DEVICE_NAME,
    sampleIntervalMs: Number(env.SIMULATOR_INTERVAL_MS ?? 1000),
    seedEnergyWh: Number.isFinite(seed) ? seed : 0,
  };
}

export interface RunOptions {
  config: SimulatorConfig;
  client?: IngestClient;
  stopSignal: AbortSignal;
  onSample?: (sample: Sample) => void;
  log?: (msg: string) => void;
  now?: () => Date;
}

export async function run(opts: RunOptions): Promise<Sample | null> {
  const {
    config,
    stopSignal,
    onSample,
    log = (m) => console.log(`[simulator] ${m}`),
    now = () => new Date(),
  } = opts;
  const client = opts.client ?? new IngestClient(config.ingestUrl);

  log(
    `upserting device id=${config.deviceId} name="${config.deviceName}" at ${config.ingestUrl}`,
  );
  await client.upsertDevice({ id: config.deviceId, name: config.deviceName });
  log(`device ready; posting telemetry every ${config.sampleIntervalMs}ms`);

  const state: GeneratorState = createState(config.seedEnergyWh);
  let last: Sample | null = null;

  while (!stopSignal.aborted) {
    const when = now();
    const s = sample(state, {
      now: when,
      config: { sampleIntervalMs: config.sampleIntervalMs },
    });
    last = s;
    try {
      await client.postTelemetry({
        deviceId: config.deviceId,
        ts: when.toISOString(),
        readings: toMetricSamples(s),
      });
      onSample?.(s);
    } catch (err) {
      log(`post failed: ${(err as Error).message}`);
    }
    await sleep(config.sampleIntervalMs, stopSignal);
  }

  return last;
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const t = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      signal.removeEventListener("abort", onAbort);
      resolve();
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

async function main(): Promise<void> {
  const config = configFromEnv();
  const controller = new AbortController();
  const log = (m: string) => console.log(`[simulator] ${m}`);

  const shutdown = (signal: string) => {
    log(`${signal} received — shutting down`);
    controller.abort();
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  const last = await run({ config, stopSignal: controller.signal, log });
  if (last) {
    log(
      `last reading: power_w=${last.power_w.toFixed(2)} voltage_v=${last.voltage_v.toFixed(2)} current_a=${last.current_a.toFixed(3)} energy_wh_total=${last.energy_wh_total.toFixed(2)}`,
    );
  } else {
    log("no readings produced");
  }
}

const isEntry = (() => {
  if (!process.argv[1]) return false;
  try {
    const entry = new URL(`file://${process.argv[1]}`).href;
    return import.meta.url === entry;
  } catch {
    return false;
  }
})();

if (isEntry) {
  main().catch((err) => {
    console.error("[simulator] fatal:", err);
    process.exit(1);
  });
}
