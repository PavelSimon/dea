import type { MetricSample } from "@deos/shared";

export interface GeneratorConfig {
  noiseStdDev: number;
  voltageCenter: number;
  voltageSpread: number;
  sampleIntervalMs: number;
}

export const DEFAULT_CONFIG: GeneratorConfig = {
  noiseStdDev: 0.05,
  voltageCenter: 235,
  voltageSpread: 2,
  sampleIntervalMs: 1000,
};

export interface GeneratorState {
  energyWhTotal: number;
}

export function createState(seedEnergyWh = 0): GeneratorState {
  return { energyWhTotal: seedEnergyWh };
}

export function hourOfDay(now: Date): number {
  return (
    now.getUTCHours() +
    now.getUTCMinutes() / 60 +
    now.getUTCSeconds() / 3600 +
    now.getUTCMilliseconds() / 3_600_000
  );
}

export function basePowerW(hour: number): number {
  if (hour <= 6 || hour >= 18) return 0;
  return Math.max(0, 1500 * Math.sin((Math.PI * (hour - 6)) / 12));
}

export function gaussian(rng: () => number = Math.random): number {
  const u1 = Math.max(rng(), Number.EPSILON);
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

export interface Sample {
  power_w: number;
  voltage_v: number;
  current_a: number;
  energy_wh_total: number;
}

export interface SampleOptions {
  now?: Date;
  hour?: number;
  rng?: () => number;
  config?: Partial<GeneratorConfig>;
}

export function sample(
  state: GeneratorState,
  opts: SampleOptions = {},
): Sample {
  const cfg = { ...DEFAULT_CONFIG, ...(opts.config ?? {}) };
  const rng = opts.rng ?? Math.random;
  const hour = opts.hour ?? hourOfDay(opts.now ?? new Date());

  const base = basePowerW(hour);
  const power_w = base === 0 ? 0 : Math.max(0, base * (1 + gaussian(rng) * cfg.noiseStdDev));
  const voltage_v = cfg.voltageCenter + (rng() * 2 - 1) * cfg.voltageSpread;
  const current_a = voltage_v === 0 ? 0 : power_w / voltage_v;

  state.energyWhTotal += (power_w * cfg.sampleIntervalMs) / 3_600_000;

  return {
    power_w,
    voltage_v,
    current_a,
    energy_wh_total: state.energyWhTotal,
  };
}

export function toMetricSamples(sample: Sample): MetricSample[] {
  return [
    { metric: "power_w", value: round(sample.power_w, 3) },
    { metric: "voltage_v", value: round(sample.voltage_v, 3) },
    { metric: "current_a", value: round(sample.current_a, 4) },
    { metric: "energy_wh_total", value: round(sample.energy_wh_total, 3) },
  ];
}

function round(v: number, places: number): number {
  const f = 10 ** places;
  return Math.round(v * f) / f;
}
