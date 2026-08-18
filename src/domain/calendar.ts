/**
 * Date arithmetic for contractual notice periods.
 *
 * Getting this wrong is the whole ballgame: a notice served one day late under
 * NEC4 cl.61.3 is worth nothing at all. So this module is pure, deterministic,
 * and has no network dependency — bank holidays are baked in rather than
 * fetched, because a failed HTTP call must never silently shift a deadline.
 */

import type { DayBasis, ISODate } from './types.js';

/**
 * England & Wales bank holidays. Extend yearly.
 * Source: gov.uk/bank-holidays (england-and-wales division).
 */
const BANK_HOLIDAYS_EW: ReadonlySet<string> = new Set([
  // 2025
  '2025-01-01', '2025-04-18', '2025-04-21', '2025-05-05', '2025-05-26',
  '2025-08-25', '2025-12-25', '2025-12-26',
  // 2026
  '2026-01-01', '2026-04-03', '2026-04-06', '2026-05-04', '2026-05-25',
  '2026-08-31', '2026-12-25', '2026-12-28',
  // 2027
  '2027-01-01', '2027-03-26', '2027-03-29', '2027-05-03', '2027-05-31',
  '2027-08-30', '2027-12-27', '2027-12-28',
  // 2028
  '2028-01-03', '2028-04-14', '2028-04-17', '2028-05-01', '2028-05-29',
  '2028-08-28', '2028-12-25', '2028-12-26',
]);

/** Latest year we hold holiday data for. Past this, working-day maths is a guess. */
export const HOLIDAY_DATA_THROUGH = 2028;

export function toDate(iso: ISODate): Date {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) throw new Error(`Invalid ISO date: ${iso}`);
  return new Date(Date.UTC(y, m - 1, d));
}

export function toISO(date: Date): ISODate {
  return date.toISOString().slice(0, 10);
}

export function today(): ISODate {
  return toISO(new Date());
}

export function isWeekend(iso: ISODate): boolean {
  const day = toDate(iso).getUTCDay();
  return day === 0 || day === 6;
}

export function isBankHoliday(iso: ISODate): boolean {
  return BANK_HOLIDAYS_EW.has(iso);
}

export function isWorkingDay(iso: ISODate): boolean {
  return !isWeekend(iso) && !isBankHoliday(iso);
}

/** Add calendar days. Negative n goes backwards. */
export function addCalendarDays(iso: ISODate, n: number): ISODate {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toISO(d);
}

/**
 * Add working days, skipping weekends and England & Wales bank holidays.
 * Day 0 is the start date itself; adding 5 working days to a Monday lands on
 * the following Monday.
 */
export function addWorkingDays(iso: ISODate, n: number): ISODate {
  if (n === 0) return iso;
  const step = n > 0 ? 1 : -1;
  let remaining = Math.abs(n);
  let cursor = iso;
  while (remaining > 0) {
    cursor = addCalendarDays(cursor, step);
    if (isWorkingDay(cursor)) remaining--;
  }
  return cursor;
}

export function addDays(iso: ISODate, n: number, basis: DayBasis): ISODate {
  return basis === 'working' ? addWorkingDays(iso, n) : addCalendarDays(iso, n);
}

/** Whole days between two dates (b - a). Negative if b precedes a. */
export function daysBetween(a: ISODate, b: ISODate): number {
  const ms = toDate(b).getTime() - toDate(a).getTime();
  return Math.round(ms / 86_400_000);
}

export function workingDaysBetween(a: ISODate, b: ISODate): number {
  if (a === b) return 0;
  const forward = a < b;
  const [from, to] = forward ? [a, b] : [b, a];
  let count = 0;
  let cursor = from;
  while (cursor < to) {
    cursor = addCalendarDays(cursor, 1);
    if (isWorkingDay(cursor)) count++;
  }
  return forward ? count : -count;
}

/** Days remaining until `due`, on the given basis, measured from `from`. */
export function daysUntil(due: ISODate, basis: DayBasis, from: ISODate = today()): number {
  return basis === 'working' ? workingDaysBetween(from, due) : daysBetween(from, due);
}

/**
 * Roll a date forward to the next working day if it lands on a weekend or bank
 * holiday. Used for payment dates — money does not move on a Sunday — but NOT
 * for notice deadlines, where the contractual date stands as written.
 */
export function rollForwardToWorkingDay(iso: ISODate): ISODate {
  let cursor = iso;
  while (!isWorkingDay(cursor)) cursor = addCalendarDays(cursor, 1);
  return cursor;
}

/**
 * The nth day of the month containing `iso`. If the month is short (day 30 in
 * February), clamps to the last day rather than spilling into the next month —
 * matching how valuation dates are read in practice.
 */
export function dayOfMonthIn(iso: ISODate, dayOfMonth: number): ISODate {
  const d = toDate(iso);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  const clamped = Math.min(dayOfMonth, lastDay);
  return toISO(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), clamped)));
}

/** The next occurrence of `dayOfMonth` strictly after `from`. */
export function nextDayOfMonth(from: ISODate, dayOfMonth: number): ISODate {
  const thisMonth = dayOfMonthIn(from, dayOfMonth);
  if (thisMonth > from) return thisMonth;
  const d = toDate(from);
  const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
  return dayOfMonthIn(toISO(next), dayOfMonth);
}

export function formatDate(iso: ISODate): string {
  return toDate(iso).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  });
}
