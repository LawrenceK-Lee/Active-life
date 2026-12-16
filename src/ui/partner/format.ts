import { formatDayMonth } from '@/domain/calendar';

/** Local calendar date of an ISO timestamp as `YYYY-MM-DD`. */
function localIso(ts: string): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** `2026-12-23T10:00:00Z` → `23 Dec`. */
export function shortDate(ts: string): string {
  return formatDayMonth(localIso(ts));
}

/** `2026-12-23T10:00:00Z` → `23 Dec 2026`. */
export function longDate(ts: string): string {
  const iso = localIso(ts);
  return `${formatDayMonth(iso)} ${iso.slice(0, 4)}`;
}
