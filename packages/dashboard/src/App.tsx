import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { METRIC_NAMES, type Device, type LatestReadings, type SeriesPoint } from "@deos/shared";
import { getLatest, getSeries, listDevices } from "./api.js";
import { LatestCard } from "./components/LatestCard.js";
import { PowerChart } from "./components/PowerChart.js";
import { ageSeconds, formatAge } from "./staleness.js";

const POLL_MS = 2_000;
const WINDOW_MS = 5 * 60 * 1_000;
const HEALTH_STALE_MS = 10_000;

function useNow(intervalMs = 1_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function App() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [latest, setLatest] = useState<LatestReadings | null>(null);
  const [series, setSeries] = useState<SeriesPoint[]>([]);
  const [error, setError] = useState<string | null>(null);
  const now = useNow(1_000);
  const initialDeviceRef = useRef(false);

  useEffect(() => {
    const ctrl = new AbortController();
    listDevices(ctrl.signal)
      .then((list) => {
        setDevices(list);
        if (!initialDeviceRef.current && list.length > 0) {
          setSelectedId(list[0]!.id);
          initialDeviceRef.current = true;
        }
      })
      .catch((err: unknown) => {
        if (ctrl.signal.aborted) return;
        setError(`devices: ${(err as Error).message}`);
      });
    return () => ctrl.abort();
  }, []);

  const poll = useCallback(
    async (id: string, signal: AbortSignal) => {
      try {
        const since = new Date(Date.now() - WINDOW_MS).toISOString();
        const [l, s] = await Promise.all([
          getLatest(id, signal),
          getSeries(id, "power_w", since, signal),
        ]);
        if (signal.aborted) return;
        setLatest(l);
        setSeries(s.points);
        setError(null);
      } catch (err) {
        if (signal.aborted) return;
        setError(`poll: ${(err as Error).message}`);
      }
    },
    [],
  );

  useEffect(() => {
    if (!selectedId) return;
    const ctrl = new AbortController();
    void poll(selectedId, ctrl.signal);
    const id = setInterval(() => void poll(selectedId, ctrl.signal), POLL_MS);
    return () => {
      ctrl.abort();
      clearInterval(id);
    };
  }, [selectedId, poll]);

  const latestIngestTs = useMemo<string | null>(() => {
    if (!latest) return null;
    let newest: number | null = null;
    for (const m of METRIC_NAMES) {
      const entry = latest.metrics[m];
      if (!entry) continue;
      const t = new Date(entry.ts).getTime();
      if (Number.isFinite(t) && (newest === null || t > newest)) newest = t;
    }
    return newest === null ? null : new Date(newest).toISOString();
  }, [latest]);

  const healthAge = ageSeconds(latestIngestTs, now);
  const healthState =
    latestIngestTs === null
      ? "unknown"
      : now - new Date(latestIngestTs).getTime() > HEALTH_STALE_MS
        ? "stale"
        : "fresh";

  return (
    <div className="layout">
      <header className="header">
        <h1>DEOS — Operator Dashboard (v0)</h1>
        <div
          className={`health ${healthState}`}
          data-testid="health"
          data-state={healthState}
        >
          last ingest {formatAge(healthAge)}
        </div>
      </header>

      <div className="device-picker">
        <label htmlFor="device">Device</label>
        <select
          id="device"
          value={selectedId ?? ""}
          onChange={(e) => setSelectedId(e.target.value || null)}
          disabled={devices.length === 0}
        >
          {devices.length === 0 ? (
            <option value="">no devices yet</option>
          ) : (
            devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))
          )}
        </select>
      </div>

      {error ? <div className="error">{error}</div> : null}

      <section className="grid">
        {METRIC_NAMES.map((m) => {
          const entry = latest?.metrics[m] ?? null;
          return (
            <LatestCard
              key={m}
              metric={m}
              ts={entry?.ts ?? null}
              value={entry?.value ?? null}
              now={now}
            />
          );
        })}
      </section>

      <section className="chart-wrap" data-testid="power-chart">
        <PowerChart points={series} />
      </section>
    </div>
  );
}
