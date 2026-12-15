/**
 * Timezone-safe date-only and local-wall-time utilities.
 *
 * Strategy (Prompt 5 §10):
 * - Date-only values ('YYYY-MM-DD') are NEVER parsed via `new Date('YYYY-MM-DD')` (which treats them as UTC
 *   and shifts dates backward/forward across local timezones). Instead they are manipulated purely as
 *   calendar { year, month, day } tuples or UTC-noon anchors when computing day counts.
 * - Flight/transport/reservation times ('HH:mm') represent destination/origin wall-clock local time
 *   and are never converted through the browser's host timezone offset.
 */

export interface CalendarDateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export function parseDateKeySafe(key: string | null | undefined): CalendarDateParts | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || '').trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const check = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function toDateKeyFromParts(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function formatLocalDateKey(date: Date = new Date()): string {
  return toDateKeyFromParts(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

export function addCalendarDays(dateKey: string, deltaDays: number): string | null {
  const p = parseDateKeySafe(dateKey);
  if (!p || !Number.isFinite(deltaDays)) return null;
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day + Math.trunc(deltaDays), 12, 0, 0));
  return toDateKeyFromParts(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** Returns (later - earlier) in whole calendar days without DST or timezone drift. */
export function diffCalendarDays(laterKey: string | null | undefined, earlierKey: string | null | undefined): number | null {
  const a = parseDateKeySafe(laterKey);
  const b = parseDateKeySafe(earlierKey);
  if (!a || !b) return null;
  const utcA = Date.UTC(a.year, a.month - 1, a.day, 12, 0, 0);
  const utcB = Date.UTC(b.year, b.month - 1, b.day, 12, 0, 0);
  return Math.round((utcA - utcB) / 86400000);
}

export function parseWallTimeMinutes(timeStr: string | null | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(timeStr || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function formatMinutesAsWallTime(totalMinutes: number): string {
  const wrapped = ((Math.trunc(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function shiftWallDateTime(
  dateKey: string,
  timeStr: string | null | undefined,
  deltaMinutes: number
): { dateKey: string; time: string } | null {
  const p = parseDateKeySafe(dateKey);
  if (!p) return null;
  const baseMins = parseWallTimeMinutes(timeStr) ?? 9 * 60;
  const sum = baseMins + Math.trunc(deltaMinutes);
  const dayShift = Math.floor(sum / 1440);
  const nextDate = addCalendarDays(dateKey, dayShift);
  if (!nextDate) return null;
  return { dateKey: nextDate, time: formatMinutesAsWallTime(sum) };
}

export function compareWallDateTimes(
  dateA: string,
  timeA: string | null | undefined,
  dateB: string,
  timeB: string | null | undefined
): number {
  const dCmp = dateA.localeCompare(dateB);
  if (dCmp !== 0) return dCmp;
  const mA = parseWallTimeMinutes(timeA) ?? -1;
  const mB = parseWallTimeMinutes(timeB) ?? -1;
  return mA - mB;
}

/**
 * Computes minutes between two wall-clock date+times assuming same local zone.
 * Only used for same-city / same-airport comparisons or explicitly flagged if timezones differ.
 */
export function diffWallMinutes(
  startDate: string,
  startTime: string | null | undefined,
  endDate: string,
  endTime: string | null | undefined
): number | null {
  const days = diffCalendarDays(endDate, startDate);
  const mStart = parseWallTimeMinutes(startTime);
  const mEnd = parseWallTimeMinutes(endTime);
  if (days == null || mStart == null || mEnd == null) return null;
  return days * 1440 + (mEnd - mStart);
}

export function formatReadableDate(dateKey: string | null | undefined): string {
  const p = parseDateKeySafe(dateKey);
  if (!p) return 'Date TBD';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dow = new Date(Date.UTC(p.year, p.month - 1, p.day, 12, 0, 0)).getUTCDay();
  return `${weekdays[dow]}, ${p.day} ${months[p.month - 1]} ${p.year}`;
}

export function formatMonthTitle(year: number, month: number): string {
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  return `${months[(month - 1 + 12) % 12]} ${year}`;
}

/** Returns Monday-first 42-cell month grid of YYYY-MM-DD date keys */
export function buildMonthGrid(year: number, month: number): { dateKey: string; inMonth: boolean; day: number }[] {
  const firstDowUtc = new Date(Date.UTC(year, month - 1, 1, 12, 0, 0)).getUTCDay();
  // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const lead = (firstDowUtc + 6) % 7;
  const firstKey = toDateKeyFromParts(year, month, 1);
  const cells: { dateKey: string; inMonth: boolean; day: number }[] = [];
  for (let i = 0; i < 42; i++) {
    const k = addCalendarDays(firstKey, i - lead)!;
    const parts = parseDateKeySafe(k)!;
    cells.push({
      dateKey: k,
      inMonth: parts.month === month && parts.year === year,
      day: parts.day
    });
  }
  return cells;
}

/** Returns 7 Monday-first date keys containing the anchor dateKey */
export function buildWeekDateKeys(anchorDateKey: string): string[] {
  const p = parseDateKeySafe(anchorDateKey);
  if (!p) return [];
  const dowUtc = new Date(Date.UTC(p.year, p.month - 1, p.day, 12, 0, 0)).getUTCDay();
  const mondayOffset = -((dowUtc + 6) % 7);
  const keys: string[] = [];
  for (let i = 0; i < 7; i++) {
    keys.push(addCalendarDays(anchorDateKey, mondayOffset + i)!);
  }
  return keys;
}

export function formatLocalTimeContext(timeStr: string | null | undefined, timezone?: string | null): string {
  if (!timeStr) return 'All day';
  if (timezone && timezone.trim()) return `${timeStr} (${timezone.trim()} local)`;
  return `${timeStr} local`;
}
