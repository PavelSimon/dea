import { describe, expect, it } from "vitest";
import {
  basePowerW,
  createState,
  hourOfDay,
  sample,
  toMetricSamples,
} from "./generator.js";

function fakeRng(seed = 1): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

describe("generator", () => {
  describe("basePowerW", () => {
    it("peaks near hour 12 (~1500 W)", () => {
      expect(basePowerW(12)).toBeCloseTo(1500, 0);
    });
    it("is 0 outside 6–18 window", () => {
      expect(basePowerW(2)).toBe(0);
      expect(basePowerW(22)).toBe(0);
      expect(basePowerW(6)).toBe(0);
      expect(basePowerW(18)).toBe(0);
    });
  });

  describe("sample() — curve over 10 samples", () => {
    it("mean power_w at hour 12 is > 1200 W", () => {
      const state = createState();
      const rng = fakeRng(42);
      const values: number[] = [];
      for (let i = 0; i < 10; i++) {
        values.push(sample(state, { hour: 12, rng }).power_w);
      }
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      expect(mean).toBeGreaterThan(1200);
    });

    it("mean power_w at hour 2 is exactly 0", () => {
      const state = createState();
      const rng = fakeRng(7);
      const values: number[] = [];
      for (let i = 0; i < 10; i++) {
        values.push(sample(state, { hour: 2, rng }).power_w);
      }
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      expect(mean).toBe(0);
    });

    it("voltage stays within 235 ± 2 V", () => {
      const state = createState();
      const rng = fakeRng(123);
      for (let i = 0; i < 100; i++) {
        const s = sample(state, { hour: 12, rng });
        expect(s.voltage_v).toBeGreaterThanOrEqual(233);
        expect(s.voltage_v).toBeLessThanOrEqual(237);
      }
    });

    it("current_a equals power_w / voltage_v", () => {
      const state = createState();
      const rng = fakeRng(9);
      const s = sample(state, { hour: 12, rng });
      expect(s.current_a).toBeCloseTo(s.power_w / s.voltage_v, 6);
    });

    it("energy_wh_total is monotonic and accumulates", () => {
      const state = createState(10);
      const rng = fakeRng(11);
      let prev = state.energyWhTotal;
      for (let i = 0; i < 20; i++) {
        const s = sample(state, {
          hour: 12,
          rng,
          config: { sampleIntervalMs: 1000 },
        });
        expect(s.energy_wh_total).toBeGreaterThanOrEqual(prev);
        prev = s.energy_wh_total;
      }
      expect(prev).toBeGreaterThan(10);
    });
  });

  describe("hourOfDay", () => {
    it("returns fractional hour from UTC Date", () => {
      const d = new Date(Date.UTC(2026, 3, 19, 12, 30, 0));
      expect(hourOfDay(d)).toBeCloseTo(12.5, 5);
    });
  });

  describe("toMetricSamples", () => {
    it("maps to the four metric names expected by ingest", () => {
      const samples = toMetricSamples({
        power_w: 1,
        voltage_v: 2,
        current_a: 3,
        energy_wh_total: 4,
      });
      expect(samples.map((s) => s.metric)).toEqual([
        "power_w",
        "voltage_v",
        "current_a",
        "energy_wh_total",
      ]);
    });
  });
});
