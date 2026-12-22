import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import type { PaymentMethod, PurchaseStatus } from '../generated/prisma/enums';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CancelPurchaseDto,
  CreatePurchaseDto,
  ListPurchasesQuery,
  PaymentMethodLabel,
  PurchaseItemDto,
  PurchaseStatusLabel,
  UpdatePurchaseDto,
} from './dto/purchases.dto';
import {
  paidLaterTotal,
  purchaseBalanceDue,
  purchasePaymentStatus,
  purchaseSubtotal,
  purchaseTotal,
  returnCreditFilter,
  returnCreditTotal,
  roundMoney,
} from './purchase-totals';

const STATUS_TO_DB: Record<PurchaseStatusLabel, PurchaseStatus> = {
  Draft: 'DRAFT',
  Received: 'RECEIVED',
  Cancelled: 'CANCELLED',
};
const STATUS_LABELS: Record<PurchaseStatus, PurchaseStatusLabel> = {
  DRAFT: 'Draft',
  RECEIVED: 'Received',
  CANCELLED: 'Cancelled',
};

const METHOD_TO_DB: Record<PaymentMethodLabel, PaymentMethod> = { Cash: 'CASH', Bank: 'BANK', Card: 'CARD' };
const METHOD_LABELS: Record<PaymentMethod, PaymentMethodLabel> = { CASH: 'Cash', BANK: 'Bank', CARD: 'Card' };

/** Everything a purchase response shows, loaded in one query. */
const purchaseInclude = {
  supplier: { select: { id: true, name: true, status: true } },
  items: {
    orderBy: { sortOrder: 'asc' },
    include: { product: { select: { id: true, name: true, sku: true, packSize: true, unit: true } } },
  },
  createdBy: { select: { name: true } },
  receivedBy: { select: { name: true } },
  cancelledBy: { select: { name: true } },
  // Module 13: later supplier payments made for this invoice.
  supplierPayments: { select: { amount: true, reversedAt: true } },
  // Module 14: supplier returns taken off this invoice.
  returns: { where: returnCreditFilter, select: { items: { select: { value: true } } } },
} satisfies Prisma.PurchaseInclude;

type PurchaseRecord = Prisma.PurchaseGetPayload<{ include: typeof purchaseInclude }>;

/** The values a draft is checked with: what is saved now, merged with what was sent. */
type DraftValues = {
  supplierId: string;
  invoiceDate: string;
  supplierInvoice: string;
  items: PurchaseItemDto[];
  discount: number;
  additionalCosts: number;
  paidAmount: number;
};

/** One purchase-number / invoice-number check at a time, so two saves never clash. */
const PURCHASE_LOCK = 'purchases-module-9';

/**
 * Module 9 — Purchasing.
 *
 * - A purchase is one supplier invoice with one or more product lines. Each line carries
 *   the batch number, expiry date (and optional manufacturing date) printed on the pack.
 * - Draft: saved, no stock yet; it can be edited or cancelled.
 * - Receive: for every line, a new batch (linked to the supplier and the purchase) and one
 *   PURCHASE row in the stock ledger are created, all together or not at all. So stock
 *   increases automatically and only through the ledger.
 * - Received purchases cannot be edited or cancelled here: stock that came in is sent back
 *   with a supplier return (Module 14), which writes PURCHASE_RETURN rows. Nothing is deleted.
 * - Subtotal, total, balance due and payment status are calculated, never typed in.
 * - Who created, received or cancelled a purchase, and when, is saved on the purchase.
 */
@Injectable()
export class PurchasesService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Read ────────────────────────────────────────────────────────────────

  /** Purchases, newest invoice first. */
  async list(query: ListPurchasesQuery) {
    const search = query.search;
    const purchases = await this.prisma.purchase.findMany({
      where: {
        ...(query.status ? { status: STATUS_TO_DB[query.status] } : {}),
        ...(query.supplierId ? { supplierId: query.supplierId } : {}),
        ...(query.productId ? { items: { some: { productId: query.productId } } } : {}),
        ...(query.from || query.to
          ? {
              invoiceDate: {
                ...(query.from ? { gte: this.dateFromIso(query.from) } : {}),
                ...(query.to ? { lte: this.dateFromIso(query.to) } : {}),
              },
            }
          : {}),
        ...(search
          ? {
              OR: [
                { purchaseNumber: { contains: search, mode: 'insensitive' } },
                { supplierInvoice: { contains: search, mode: 'insensitive' } },
                { supplier: { name: { contains: search, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: purchaseInclude,
      orderBy: [{ invoiceDate: 'desc' }, { purchaseNumber: 'desc' }],
    });

    return purchases
      .map((purchase) => this.toClient(purchase))
      .filter((purchase) => !query.paymentStatus || purchase.paymentStatus === query.paymentStatus);
  }

  async details(id: string) {
    return this.toClient(await this.findOrFail(id));
  }

  /** The number the next new purchase will get (shown on the New Purchase form). */
  async nextNumber() {
    const count = await this.prisma.purchase.count();
    return { purchaseNumber: this.formatNumber(count + 1) };
  }

  // ─── Draft: add / edit / cancel ──────────────────────────────────────────

  /** Saves a new purchase as a Draft. No stock changes until it is received. */
  async create(dto: CreatePurchaseDto, user: AuthUser) {
    const values: DraftValues = {
      supplierId: dto.supplierId,
      invoiceDate: dto.invoiceDate,
      supplierInvoice: dto.supplierInvoice,
      items: dto.items,
      discount: dto.discount ?? 0,
      additionalCosts: dto.additionalCosts ?? 0,
      paidAmount: dto.paidAmount ?? 0,
    };
    await this.validateDraft(values);

    const id = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${PURCHASE_LOCK}))`;
      await this.assertInvoiceFree(tx, values.supplierId, values.supplierInvoice);

      const count = await tx.purchase.count();
      const purchase = await tx.purchase.create({
        data: {
          purchaseNumber: this.formatNumber(count + 1),
          supplierId: values.supplierId,
          invoiceDate: this.dateFromIso(values.invoiceDate),
          supplierInvoice: values.supplierInvoice,
          discount: values.discount,
          additionalCosts: values.additionalCosts,
          paidAmount: values.paidAmount,
          paymentMethod: this.paymentMethodFor(values.paidAmount, dto.paymentMethod),
          notes: dto.notes || null,
          invoiceAttachmentUrl: dto.invoiceAttachmentUrl || null,
          createdById: user.id,
          items: { create: this.itemRows(values.items) },
        },
      });
      return purchase.id;
    });

    return this.details(id);
  }

  /** Edits a Draft. Only the fields sent change; `items`, when sent, replaces every line. */
  async update(id: string, dto: UpdatePurchaseDto) {
    const current = await this.findOrFail(id);
    this.assertDraft(current, 'edited');

    const values: DraftValues = {
      supplierId: dto.supplierId ?? current.supplierId,
      invoiceDate: dto.invoiceDate ?? this.isoFromDate(current.invoiceDate),
      supplierInvoice: dto.supplierInvoice ?? current.supplierInvoice,
      items: dto.items ?? current.items.map((item) => this.itemToDto(item)),
      discount: dto.discount ?? Number(current.discount),
      additionalCosts: dto.additionalCosts ?? Number(current.additionalCosts),
      paidAmount: dto.paidAmount ?? Number(current.paidAmount),
    };
    await this.validateDraft(values);

    const method =
      dto.paymentMethod ?? (current.paymentMethod ? METHOD_LABELS[current.paymentMethod] : undefined);

    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${PURCHASE_LOCK}))`;

      // Read again inside the lock: someone may have received or cancelled it meanwhile.
      const fresh = await tx.purchase.findUniqueOrThrow({ where: { id }, select: { status: true } });
      if (fresh.status !== 'DRAFT') throw new BadRequestException('Only draft purchases can be edited.');

      await this.assertInvoiceFree(tx, values.supplierId, values.supplierInvoice, id);

      if (dto.items) await tx.purchaseItem.deleteMany({ where: { purchaseId: id } });

      await tx.purchase.update({
        where: { id },
        data: {
          supplierId: values.supplierId,
          invoiceDate: this.dateFromIso(values.invoiceDate),
          supplierInvoice: values.supplierInvoice,
          discount: values.discount,
          additionalCosts: values.additionalCosts,
          paidAmount: values.paidAmount,
          paymentMethod: this.paymentMethodFor(values.paidAmount, method),
          notes: dto.notes !== undefined ? dto.notes || null : current.notes,
          invoiceAttachmentUrl:
            dto.invoiceAttachmentUrl !== undefined ? dto.invoiceAttachmentUrl || null : current.invoiceAttachmentUrl,
          ...(dto.items ? { items: { create: this.itemRows(dto.items) } } : {}),
        },
      });
    });

    return this.details(id);
  }

  /** Cancels a Draft (no stock was added, so nothing is reversed). The record is kept. */
  async cancel(id: string, dto: CancelPurchaseDto, user: AuthUser) {
    const current = await this.findOrFail(id);
    this.assertDraft(current, 'cancelled');

    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${PURCHASE_LOCK}))`;
      const fresh = await tx.purchase.findUniqueOrThrow({ where: { id }, select: { status: true } });
      if (fresh.status !== 'DRAFT') throw new BadRequestException('Only draft purchases can be cancelled.');

      await tx.purchase.update({
        where: { id },
        data: {
          status: 'CANCELLED',
          cancelledById: user.id,
          cancelledAt: new Date(),
          cancelReason: dto.reason || null,
        },
      });
    });

    return this.details(id);
  }

  // ─── Receive (adds stock) ────────────────────────────────────────────────

  /**
   * Receives a Draft: for every line, one new batch (linked to the supplier and this
   * purchase) and one PURCHASE row in the stock ledger. All or nothing.
   */
  async receive(id: string, user: AuthUser) {
    const current = await this.findOrFail(id);
    this.assertDraft(current, 'received');

    // Checked again here: a product, supplier or batch may have changed since the draft was saved.
    await this.validateDraft({
      supplierId: current.supplierId,
      invoiceDate: this.isoFromDate(current.invoiceDate),
      supplierInvoice: current.supplierInvoice,
      items: current.items.map((item) => this.itemToDto(item)),
      discount: Number(current.discount),
      additionalCosts: Number(current.additionalCosts),
      paidAmount: Number(current.paidAmount),
    });

    const today = this.todayIso();

    await this.saveBatches(() =>
      this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${PURCHASE_LOCK}))`;

        const purchase = await tx.purchase.findUniqueOrThrow({ where: { id }, include: { items: true } });
        if (purchase.status !== 'DRAFT') throw new BadRequestException('Only draft purchases can be received.');

        for (const [index, item] of purchase.items.entries()) {
          await this.assertBatchNumberFree(tx, item.productId, item.batchNumber, `Line ${index + 1}`);

          const batch = await tx.productBatch.create({
            data: {
              productId: item.productId,
              batchNumber: item.batchNumber,
              manufacturingDate: item.manufacturingDate,
              expiryDate: item.expiryDate,
              receivedDate: this.dateFromIso(today),
              unitCost: item.unitCost,
              supplierId: purchase.supplierId,
              purchaseId: purchase.id,
            },
          });

          await tx.inventoryTransaction.create({
            data: {
              type: 'PURCHASE',
              productId: item.productId,
              batchId: batch.id,
              quantity: item.quantity,
              reference: purchase.purchaseNumber,
              recordedById: user.id,
            },
          });

          await tx.purchaseItem.update({ where: { id: item.id }, data: { batchId: batch.id } });
        }

        await tx.purchase.update({
          where: { id },
          data: {
            status: 'RECEIVED',
            receivedDate: this.dateFromIso(today),
            receivedById: user.id,
            receivedAt: new Date(),
          },
        });
      }),
    );

    return this.details(id);
  }

  // ─── Checks ──────────────────────────────────────────────────────────────

  /** Every rule a draft must pass (same messages as the frontend validatePurchase). */
  private async validateDraft(values: DraftValues) {
    const today = this.todayIso();

    const supplier = await this.prisma.supplier.findUnique({
      where: { id: values.supplierId },
      select: { status: true },
    });
    if (!supplier) throw new NotFoundException('Supplier not found.');
    if (supplier.status !== 'ACTIVE') {
      throw new BadRequestException('This supplier is inactive. Activate the supplier before recording a purchase.');
    }

    if (values.invoiceDate > today) throw new BadRequestException('Invoice date cannot be in the future.');
    if (values.items.length === 0) throw new BadRequestException('Add at least one product.');

    const productIds = [...new Set(values.items.map((item) => item.productId))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, name: true, status: true },
    });
    const productById = new Map(products.map((product) => [product.id, product]));

    const seen = new Set<string>();
    for (const [index, item] of values.items.entries()) {
      const line = `Line ${index + 1}`;
      const product = productById.get(item.productId);

      if (!product) throw new BadRequestException(`${line}: product not found.`);
      if (product.status !== 'ACTIVE') {
        throw new BadRequestException(`${line}: ${product.name} is inactive. Activate it before adding stock.`);
      }
      if (item.manufacturingDate && item.manufacturingDate > today) {
        throw new BadRequestException(`${line}: manufacturing date cannot be in the future.`);
      }
      if (item.manufacturingDate && item.expiryDate <= item.manufacturingDate) {
        throw new BadRequestException(`${line}: expiry must be after the manufacturing date.`);
      }
      // Expired stock must never come in as sellable stock.
      if (item.expiryDate <= today) {
        throw new BadRequestException(`${line}: this batch is already expired and cannot be received.`);
      }

      const key = `${item.productId}|${item.batchNumber.trim().toLowerCase()}`;
      if (seen.has(key)) throw new BadRequestException(`${line}: the same batch is entered twice.`);
      seen.add(key);

      await this.assertBatchNumberFree(this.prisma, item.productId, item.batchNumber, line);
    }

    const subtotal = purchaseSubtotal(values.items);
    const total = purchaseTotal(values);
    if (values.discount > subtotal) {
      throw new BadRequestException('Discount cannot be negative or more than the items total.');
    }
    if (values.paidAmount > total) {
      throw new BadRequestException('Amount paid must be between zero and the invoice total.');
    }
  }

  /** A supplier invoice number is recorded once per supplier (cancelled purchases do not count). */
  private async assertInvoiceFree(
    db: Prisma.TransactionClient,
    supplierId: string,
    supplierInvoice: string,
    exceptId?: string,
  ) {
    const existing = await db.purchase.findFirst({
      where: {
        supplierId,
        status: { not: 'CANCELLED' },
        supplierInvoice: { equals: supplierInvoice, mode: 'insensitive' },
        ...(exceptId ? { NOT: { id: exceptId } } : {}),
      },
      select: { purchaseNumber: true },
    });
    if (existing) {
      throw new ConflictException(`This supplier invoice number is already recorded (${existing.purchaseNumber}).`);
    }
  }

  /** Batch numbers are unique per product, ignoring upper / lower case (same rule as Module 6). */
  private async assertBatchNumberFree(
    db: PrismaService | Prisma.TransactionClient,
    productId: string,
    batchNumber: string,
    line: string,
  ) {
    const existing = await db.productBatch.findFirst({
      where: { productId, batchNumber: { equals: batchNumber.trim(), mode: 'insensitive' } },
      select: { id: true },
    });
    if (existing) throw new ConflictException(`${line}: batch ${batchNumber.trim()} already exists for this product.`);
  }

  private assertDraft(purchase: PurchaseRecord, action: 'edited' | 'received' | 'cancelled') {
    if (purchase.status === 'DRAFT') return;
    if (purchase.status === 'RECEIVED' && action !== 'received') {
      throw new BadRequestException(
        `Received purchases cannot be ${action}. Record a supplier return to send stock back.`,
      );
    }
    throw new BadRequestException(`Only draft purchases can be ${action}.`);
  }

  private async findOrFail(id: string) {
    const purchase = await this.prisma.purchase.findUnique({ where: { id }, include: purchaseInclude });
    if (!purchase) throw new NotFoundException('Purchase not found.');
    return purchase;
  }

  /** Two receives at the same moment with the same batch number: the database refuses the second one. */
  private async saveBatches<T>(write: () => Promise<T>) {
    try {
      return await write();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('One of these batch numbers already exists for its product.');
      }
      throw error;
    }
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  private itemRows(items: PurchaseItemDto[]) {
    return items.map((item, index) => ({
      productId: item.productId,
      quantity: item.quantity,
      unitCost: item.unitCost,
      batchNumber: item.batchNumber.trim(),
      manufacturingDate: item.manufacturingDate ? this.dateFromIso(item.manufacturingDate) : null,
      expiryDate: this.dateFromIso(item.expiryDate),
      sortOrder: index,
    }));
  }

  private itemToDto(item: PurchaseRecord['items'][number]): PurchaseItemDto {
    return {
      productId: item.productId,
      quantity: item.quantity,
      unitCost: Number(item.unitCost),
      batchNumber: item.batchNumber,
      ...(item.manufacturingDate ? { manufacturingDate: this.isoFromDate(item.manufacturingDate) } : {}),
      expiryDate: this.isoFromDate(item.expiryDate),
    };
  }

  /** A payment method is saved only when something was paid (default Bank, as in the frontend form). */
  private paymentMethodFor(paidAmount: number, method?: PaymentMethodLabel): PaymentMethod | null {
    return paidAmount > 0 ? METHOD_TO_DB[method ?? 'Bank'] : null;
  }

  /** The shape the frontend uses (Purchase in data/purchases/purchases.ts), plus names and totals. */
  private toClient(purchase: PurchaseRecord) {
    const subtotal = purchaseSubtotal(purchase.items);
    const total = purchaseTotal(purchase);
    const paidLater = paidLaterTotal(purchase.supplierPayments);
    const returnCredit = returnCreditTotal(purchase.returns);

    return {
      id: purchase.id,
      purchaseNumber: purchase.purchaseNumber,
      supplierId: purchase.supplierId,
      supplierName: purchase.supplier.name,
      invoiceDate: this.isoFromDate(purchase.invoiceDate),
      supplierInvoice: purchase.supplierInvoice,
      status: STATUS_LABELS[purchase.status],
      items: purchase.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        productName: item.product.name,
        productSku: item.product.sku,
        productPack: item.product.packSize,
        productUnit: item.product.unit,
        quantity: item.quantity,
        unitCost: Number(item.unitCost),
        lineTotal: roundMoney(item.quantity * Number(item.unitCost)),
        batchNumber: item.batchNumber,
        ...(item.manufacturingDate ? { manufacturingDate: this.isoFromDate(item.manufacturingDate) } : {}),
        expiryDate: this.isoFromDate(item.expiryDate),
        /** The batch created when the purchase was received. Null for a draft. */
        batchId: item.batchId,
      })),
      discount: Number(purchase.discount),
      additionalCosts: Number(purchase.additionalCosts),
      paidAmount: Number(purchase.paidAmount),
      ...(purchase.paymentMethod ? { paymentMethod: METHOD_LABELS[purchase.paymentMethod] } : {}),
      ...(purchase.notes ? { notes: purchase.notes } : {}),
      ...(purchase.invoiceAttachmentUrl ? { invoiceAttachmentUrl: purchase.invoiceAttachmentUrl } : {}),
      ...(purchase.receivedDate ? { receivedDate: this.isoFromDate(purchase.receivedDate) } : {}),

      // Calculated, never stored.
      subtotal,
      total,
      /** Paid later for this invoice with supplier payments (Module 13), reversed ones not counted. */
      paidLater,
      /** Taken off this invoice by approved supplier returns (Module 14). */
      returnCredit,
      /** Still owed on this invoice: total − paid on the invoice − paid later − return credit. */
      balanceDue: purchaseBalanceDue(purchase, paidLater + returnCredit),
      paymentStatus: purchasePaymentStatus(purchase, paidLater + returnCredit),
      totalQuantity: purchase.items.reduce((sum, item) => sum + item.quantity, 0),

      // Who did what, and when.
      createdBy: purchase.createdBy?.name ?? null,
      receivedBy: purchase.receivedBy?.name ?? null,
      receivedAt: purchase.receivedAt?.toISOString() ?? null,
      cancelledBy: purchase.cancelledBy?.name ?? null,
      cancelledAt: purchase.cancelledAt?.toISOString() ?? null,
      ...(purchase.cancelReason ? { cancelReason: purchase.cancelReason } : {}),
      createdAt: purchase.createdAt.toISOString(),
      updatedAt: purchase.updatedAt.toISOString(),
    };
  }

  private formatNumber(value: number) {
    return `PUR-${String(value).padStart(6, '0')}`;
  }

  /** Today as YYYY-MM-DD in the server's local time zone (the shop's time zone), as in Module 6. */
  private todayIso() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  /** "2027-01-10" → the DATE value Prisma saves (midnight UTC). */
  private dateFromIso(iso: string) {
    return new Date(`${iso}T00:00:00.000Z`);
  }

  /** DATE value from the database → "2027-01-10". */
  private isoFromDate(date: Date) {
    return date.toISOString().slice(0, 10);
  }
}