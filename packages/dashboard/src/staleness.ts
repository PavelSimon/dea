export const STALE_THRESHOLD_MS = 30_000;

export function ageSeconds(tsIso: string | null | undefined, now = Date.now()): number | null {
  if (!tsIso) return null;
  const t = new Date(tsIso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.round((now - t) / 1000));
}

export function isStale(tsIso: string | null | undefined, now = Date.now()): boolean {
  if (!tsIso) return true;
  const t = new Date(tsIso).getTime();
  if (Number.isNaN(t)) return true;
  return now - t > STALE_THRESHOLD_MS;
}

export function formatAge(seconds: number | null): string {
  if (seconds === null) return "no data";
  if (seconds < 60) return `${seconds}s ago`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${s}s ago`;
}
