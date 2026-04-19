export type DeviceId = string;

export const METRIC_NAMES = [
  "power_w",
  "voltage_v",
  "current_a",
  "energy_wh_total",
] as const;

export type MetricName = (typeof METRIC_NAMES)[number];

export interface MetricSample {
  metric: MetricName;
  value: number;
}

export interface TelemetryReading {
  deviceId: DeviceId;
  ts?: string;
  readings: MetricSample[];
}

export interface Device {
  id: DeviceId;
  name: string;
  createdAt: string;
}

export interface SeriesPoint {
  ts: string;
  value: number;
}

export interface LatestReadings {
  deviceId: DeviceId;
  metrics: Record<MetricName, { ts: string; value: number } | null>;
}

export function isMetricName(value: string): value is MetricName {
  return (METRIC_NAMES as readonly string[]).includes(value);
}
