import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { SeriesPoint } from "@deos/shared";

export interface PowerChartProps {
  points: SeriesPoint[];
  width?: number;
  height?: number;
}

function formatClock(ts: string): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export function PowerChart({ points, width, height }: PowerChartProps) {
  const data = points.map((p) => ({
    ts: p.ts,
    clock: formatClock(p.ts),
    power_w: p.value,
  }));

  const chart = (
    <LineChart
      data={data}
      margin={{ top: 12, right: 20, left: 0, bottom: 8 }}
      {...(width !== undefined && height !== undefined ? { width, height } : {})}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
      <XAxis dataKey="clock" stroke="#6b7280" minTickGap={40} />
      <YAxis stroke="#6b7280" domain={["auto", "auto"]} unit=" W" width={70} />
      <Tooltip
        contentStyle={{
          background: "#0f172a",
          border: "1px solid #334155",
        }}
        labelStyle={{ color: "#e5e7eb" }}
        formatter={(v: number) => [`${v.toFixed(1)} W`, "power"]}
      />
      <Line
        type="monotone"
        dataKey="power_w"
        stroke="#10b981"
        strokeWidth={2}
        dot={{ r: 2 }}
        isAnimationActive={false}
      />
    </LineChart>
  );

  if (width !== undefined && height !== undefined) return chart;

  return (
    <ResponsiveContainer width="100%" height="100%">
      {chart}
    </ResponsiveContainer>
  );
}
