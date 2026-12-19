/*
 * Module 13 — dates and money helpers shared by supplier payments and cash.
 * The shop's day is the server's local day (same as every other module).
 */

/** Rounds to paisa (2 decimals). */
export const roundMoney = (value: number) => Math.round(value * 100) / 100;

/** Today as YYYY-MM-DD in the server's local time zone. */
export function todayIso() {
  return localIsoDate(new Date());
}

/** A moment → the shop's local date "2027-01-10". */
export function localIsoDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** A moment → local time "14:05". */
export function localTime(date: Date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** "2027-01-10" → the DATE value Prisma saves (midnight UTC). */
export function dateFromIso(iso: string) {
  return new Date(`${iso}T00:00:00.000Z`);
}

/** DATE value from the database → "2027-01-10". */
export function isoFromDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

/** Start of a local day, and start of the day after (for timestamps such as cancelledAt). */
export function localDayRange(from: string, to: string) {
  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  end.setDate(end.getDate() + 1);
  return { start, end };
}

export function formatMoney(value: number) {
  return value.toLocaleString('en-PK', { maximumFractionDigits: 2 });
}

/**
 * The same lock for supplier payments, their reversals and cash-day closing, so a cash
 * payment can never slip into a day while it is being closed, and references never clash.
 */
export const PAYMENTS_LOCK = 'payments-cash-module-13';