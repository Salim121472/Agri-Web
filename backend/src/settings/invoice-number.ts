import type { Prisma } from '../generated/prisma/client';

/*
 * Module 24 — invoice numbering, in one place for Sales (Module 11) and Settings.
 * It looks like "INV-000001": the prefix from Settings and at least 6 digits.
 */

type Db = Pick<Prisma.TransactionClient, 'businessSetting' | '$queryRaw'>;

/** The number the next invoice gets: the one from Settings, but never one that was already used. */
export async function upcomingInvoiceNumber(db: Db, wanted: number) {
  const [{ last }] = await db.$queryRaw<{ last: number }[]>`
    SELECT COALESCE(MAX(SUBSTRING("invoiceNumber" FROM '[0-9]+$')::int), 0) AS last FROM "Sale"`;
  return Math.max(last + 1, wanted);
}

/** The full invoice number for a new sale, e.g. "INV-000001". Call it inside the sales lock. */
export async function nextInvoiceNumber(db: Db) {
  const settings = await db.businessSetting.findUnique({
    where: { id: 1 },
    select: { invoicePrefix: true, nextInvoiceNumber: true },
  });
  const number = await upcomingInvoiceNumber(db, settings?.nextInvoiceNumber ?? 1);
  return `${settings?.invoicePrefix ?? 'INV'}-${String(number).padStart(6, '0')}`;
}