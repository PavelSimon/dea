import type {
  Device,
  LatestReadings,
  MetricName,
  SeriesPoint,
} from "@deos/shared";

const BASE = import.meta.env.VITE_INGEST_URL ?? "";

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { signal });
  if (!res.ok) {
    throw new Error(`${res.status} ${res.statusText} from ${path}`);
  }
  return (await res.json()) as T;
}

export async function listDevices(signal?: AbortSignal): Promise<Device[]> {
  const { devices } = await getJson<{ devices: Device[] }>(
    "/api/v0/devices",
    signal,
  );
  return devices;
}

export async function getLatest(
  deviceId: string,
  signal?: AbortSignal,
): Promise<LatestReadings> {
  return getJson<LatestReadings>(`/api/v0/devices/${deviceId}/latest`, signal);
}

export interface SeriesResponse {
  deviceId: string;
  metric: MetricName;
  since: string;
  points: SeriesPoint[];
}

export async function getSeries(
  deviceId: string,
  metric: MetricName,
  sinceIso: string,
  signal?: AbortSignal,
): Promise<SeriesResponse> {
  const qs = new URLSearchParams({ metric, since: sinceIso });
  return getJson<SeriesResponse>(
    `/api/v0/devices/${deviceId}/series?${qs.toString()}`,
    signal,
  );
}
