import type { MetricName } from "@deos/shared";
import { formatAge, ageSeconds, isStale } from "../staleness.js";

const METRIC_LABELS: Record<MetricName, { label: string; unit: string; digits: number }> = {
  power_w: { label: "Power", unit: "W", digits: 1 },
  voltage_v: { label: "Voltage", unit: "V", digits: 1 },
  current_a: { label: "Current", unit: "A", digits: 2 },
  energy_wh_total: { label: "Energy total", unit: "Wh", digits: 0 },
};

export interface LatestCardProps {
  metric: MetricName;
  ts: string | null;
  value: number | null;
  now: number;
}

export function LatestCard({ metric, ts, value, now }: LatestCardProps) {
  const stale = isStale(ts, now);
  const age = ageSeconds(ts, now);
  const meta = METRIC_LABELS[metric];
  const formatted =
    value === null || value === undefined
      ? "—"
      : `${value.toFixed(meta.digits)} ${meta.unit}`;

  return (
    <div
      className={`card${stale ? " stale" : ""}`}
      data-testid={`card-${metric}`}
      data-stale={stale ? "true" : "false"}
    >
      <div className="label">{meta.label}</div>
      <div className="value">{formatted}</div>
      <div className="age">updated {formatAge(age)}</div>
    </div>
  );
}
