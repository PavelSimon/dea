import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import type { SeriesPoint } from "@deos/shared";
import { PowerChart } from "./PowerChart.js";

function makePoints(n: number): SeriesPoint[] {
  const t0 = new Date("2026-04-19T20:00:00Z").getTime();
  const points: SeriesPoint[] = [];
  for (let i = 0; i < n; i++) {
    points.push({
      ts: new Date(t0 + i * 1_000).toISOString(),
      value: 200 + i * 10,
    });
  }
  return points;
}

describe("PowerChart", () => {
  it("renders one dot per point for 10 power_w points", () => {
    const points = makePoints(10);
    const { container } = render(
      <PowerChart points={points} width={600} height={300} />,
    );
    const dots = container.querySelectorAll(".recharts-line-dot");
    expect(dots.length).toBe(10);
  });

  it("renders no line dots when there are zero points", () => {
    const { container } = render(
      <PowerChart points={[]} width={600} height={300} />,
    );
    const dots = container.querySelectorAll(".recharts-line-dot");
    expect(dots.length).toBe(0);
  });
});
