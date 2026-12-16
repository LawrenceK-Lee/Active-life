// Calendar-date helpers for ISO `YYYY-MM-DD` strings.
//
// Dates are converted to integer day numbers (days since 1970-01-01, proleptic Gregorian)
// with pure arithmetic, so no timezone or DST rule can ever shift a day.

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

// Howard Hinnant's days_from_civil / civil_from_days algorithms.
function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = (month + 9) % 12; // March = 0
  const doy = Math.floor((153 * mp + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function civilFromDays(dayNumber: number): [number, number, number] {
  const z = dayNumber + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
  );
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  const year = yoe + era * 400 + (month <= 2 ? 1 : 0);
  return [year, month, day];
}

/** True for a real calendar date written exactly as `YYYY-MM-DD` (e.g. rejects 2026-02-30). */
export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const [y, m, d] = civilFromDays(daysFromCivil(year, month, day));
  return y === year && m === month && d === day;
}

/** Days since 1970-01-01. Throws RangeError for anything that is not a valid ISO date. */
export function toDayNumber(iso: string): number {
  if (!isValidIsoDate(iso)) throw new RangeError(`Invalid ISO date: ${iso}`);
  const [year, month, day] = iso.split('-').map(Number);
  return daysFromCivil(year, month, day);
}

/** Inverse of `toDayNumber`. Throws RangeError outside years 0000–9999. */
export function fromDayNumber(dayNumber: number): string {
  if (!Number.isInteger(dayNumber))
    throw new RangeError(`Day number must be an integer: ${dayNumber}`);
  const [year, month, day] = civilFromDays(dayNumber);
  if (year < 0 || year > 9999) throw new RangeError(`Year out of range: ${year}`);
  const pad = (n: number, width: number) => String(n).padStart(width, '0');
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

/** `iso` shifted by `days` (may be negative). */
export function addDays(iso: string, days: number): string {
  return fromDayNumber(toDayNumber(iso) + days);
}

/** Whole days from `b` to `a` (`a − b`): positive when `a` is later. */
export function diffDays(a: string, b: string): number {
  return toDayNumber(a) - toDayNumber(b);
}
