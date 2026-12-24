import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import type {
  PaymentMethod,
  ReturnCondition,
  ReturnResolution,
  ReturnStatus,
  ReturnType as ReturnKind,
} from '../generated/prisma/enums';
import { Prisma } from '../generated/prisma/client';
import {
  PAYMENTS_LOCK,
  dateFromIso,
  formatMoney,
  localDayRange,
  localIsoDate,
  roundMoney,
  todayIso,
} from '../payments/payments.dates';
import { SupplierPaymentsService } from '../payments/supplier-payments.service';
import { PrismaService } from '../prisma/prisma.service';
import { purchaseSubtotal } from '../purchases/purchase-totals';
import { saleGoodsValue, saleSubtotal, saleTotal } from '../sales/sale-totals';
import { SALES_LOCK } from '../sales/sales.service';
import { hasPermission } from '../users/permissions';
import type {
  CreateReturnDto,
  ListReturnsQuery,
  RefundMethodLabel,
  RejectReturnDto,
  ReturnConditionLabel,
  ReturnResolutionLabel,
  ReturnSourceQuery,
  ReturnStatusLabel,
  ReturnTypeLabel,
} from './dto/returns.dto';

const TYPE_TO_DB: Record<ReturnTypeLabel, ReturnKind> = {
  'Customer return': 'CUSTOMER_RETURN',
  'Supplier return': 'SUPPLIER_RETURN',
};
const TYPE_LABELS: Record<ReturnKind, ReturnTypeLabel> = {
  CUSTOMER_RETURN: 'Customer return',
  SUPPLIER_RETURN: 'Supplier return',
};
const STATUS_TO_DB: Record<ReturnStatusLabel, ReturnStatus> = {
  Pending: 'PENDING',
  Completed: 'COMPLETED',
  Rejected: 'REJECTED',
};
const STATUS_LABELS: Record<ReturnStatus, ReturnStatusLabel> = {
  PENDING: 'Pending',
  COMPLETED: 'Completed',
  REJECTED: 'Rejected',
};
const RESOLUTION_TO_DB: Record<ReturnResolutionLabel, ReturnResolution> = {
  Refund: 'REFUND',
  Credit: 'CREDIT',
  'No financial adjustment': 'NONE',
};
const RESOLUTION_LABELS: Record<ReturnResolution, ReturnResolutionLabel> = {
  REFUND: 'Refund',
  CREDIT: 'Credit',
  NONE: 'No financial adjustment',
};
const METHOD_TO_DB: Record<RefundMethodLabel, PaymentMethod> = { Cash: 'CASH', Bank: 'BANK', Card: 'CARD' };
const METHOD_LABELS: Record<PaymentMethod, RefundMethodLabel> = { CASH: 'Cash', BANK: 'Bank', CARD: 'Card' };
const CONDITION_TO_DB: Record<ReturnConditionLabel, ReturnCondition> = { Restock: 'RESTOCK', Damaged: 'DAMAGED' };
const CONDITION_LABELS: Record<ReturnCondition, ReturnConditionLabel> = { RESTOCK: 'Restock', DAMAGED: 'Damaged' };

const DEFAULT_LIST_LIMIT = 500;

/** Everything a return response shows, loaded in one query. */
const returnInclude = {
  items: {
    orderBy: { sortOrder: 'asc' },
    include: { batch: { select: { batchNumber: true } }, product: { select: { sku: true } } },
  },
  sale: { select: { invoiceNumber: true, customerId: true, customerName: true } },
  purchase: { select: { purchaseNumber: true, supplierId: true, supplier: { select: { name: true } } } },
  createdBy: { select: { name: true } },
  completedBy: { select: { name: true } },
  rejectedBy: { select: { name: true } },
} satisfies Prisma.ReturnInclude;

type ReturnRecord = Prisma.ReturnGetPayload<{ include: typeof returnInclude }>;
type Db = Prisma.TransactionClient | PrismaService;

/** One line of the original invoice: a product and one batch. */
type SourceLine = {
  productId: string;
  productName: string;
  batchId: string;
  batchNumber: string;
  /** Units sold (customer) or received (supplier). */
  quantity: number;
  /** Units already returned or waiting for approval. */
  returned: number;
  /** Units in the batch now. */
  inStock: number;
  /** Price per unit after the invoice discount, not rounded. */
  exactUnitValue: number;
  unitCost: number;
};

/** The original sale or purchase, with what was already returned from it. */
type Source = {
  type: ReturnKind;
  id: string;
  reference: string;
  partyId: string | null;
  partyName: string;
  lines: SourceLine[];
  /** Value of all goods on the invoice, after its discount. */
  goodsValue: number;
  /** Value of the returns already made or waiting for approval. */
  returnedValue: number;
  /** Customer returns: money paid on the invoice that was not refunded yet. */
  refundable: number;
};

/** The part of a return the rules are checked with, when it is requested and again when it is approved. */
type CheckInput = {
  items: { productId: string; batchId: string; quantity: number }[];
  value: number;
  resolution: ReturnResolution;
  refundMethod: PaymentMethod | null;
};

/**
 * Module 14 — Returns & Adjustments.
 *
 * - Customer return: goods from a completed sale. Supplier return: goods from a received purchase.
 * - The original sale or purchase is never edited or deleted. A return is linked to it.
 * - A return starts as Pending and changes nothing. Approving it (needs "returns.approve")
 *   writes the reverse rows in the stock ledger, on the same batches, all together or not at all:
 *     customer, Restock  → CUSTOMER_RETURN +units (sellable again unless the batch is expired)
 *     customer, Damaged  → CUSTOMER_RETURN +units and DAMAGED −units (never sellable)
 *     supplier           → PURCHASE_RETURN −units (damaged and expired stock can be sent back too)
 * - Money is read from the completed return, so it is never typed twice: refunds show in
 *   Payments & Cash (13), customer credit on the credit ledger (12), and supplier credit
 *   lowers the supplier payable (8, 13) and the balance due of the purchase (9).
 * - Units are worth their price on the original invoice, after its discount. All returns of one
 *   invoice never add up to more units, or more money, than the invoice.
 * - A cash refund cannot be approved on a cash day that is already closed (13).
 * - Batch costs are shown only to roles with "products.cost", supplier returns only to
 *   roles with "purchases.view".
 */
@Injectable()
export class ReturnsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly supplierPayments: SupplierPaymentsService,
  ) {}

  // ─── Read ────────────────────────────────────────────────────────────────

  /** Returns, newest first. */
  async list(query: ListReturnsQuery, user: AuthUser) {
    const search = query.search;
    const contains = { contains: search, mode: 'insensitive' as const };
    const range = query.from || query.to ? localDayRange(query.from ?? '2000-01-01', query.to ?? '9999-12-30') : null;

    const returns = await this.prisma.return.findMany({
      where: {
        AND: [
          query.type ? { type: TYPE_TO_DB[query.type] } : {},
          hasPermission(user.role, 'purchases.view') ? {} : { type: 'CUSTOMER_RETURN' },
          query.status ? { status: STATUS_TO_DB[query.status] } : {},
          range ? { createdAt: { gte: range.start, lt: range.end } } : {},
          search
            ? {
                OR: [
                  { returnNumber: contains },
                  { sale: { invoiceNumber: contains } },
                  { sale: { customerName: contains } },
                  { purchase: { purchaseNumber: contains } },
                  { purchase: { supplier: { name: contains } } },
                  { items: { some: { productName: contains } } },
                ],
              }
            : {},
        ],
      },
      include: returnInclude,
      orderBy: { createdAt: 'desc' },
      take: query.limit ?? DEFAULT_LIST_LIMIT,
    });

    return returns.map((item) => this.toClient(item, user));
  }

  async details(id: string, user: AuthUser) {
    const item = await this.prisma.return.findUnique({ where: { id }, include: returnInclude });
    if (!item) throw new NotFoundException('Return not found.');
    this.assertCanUse(item.type, user);
    return this.toClient(item, user);
  }

  /** What the New Return form needs: the lines of one invoice and how many units can still be returned. */
  async source(query: ReturnSourceQuery, user: AuthUser) {
    const type = TYPE_TO_DB[query.type];
    this.assertCanUse(type, user);

    const source = await this.loadSource(this.prisma, type, query.sourceId);
    const isCustomer = type === 'CUSTOMER_RETURN';
    const canSeeCost = hasPermission(user.role, 'products.cost');

    return {
      type: query.type,
      sourceId: source.id,
      reference: source.reference,
      partyId: source.partyId,
      partyName: source.partyName,
      /** Customer: money that can still be refunded. Supplier: what the shop owes, the most a credit can be. */
      ...(isCustomer
        ? { refundable: source.refundable }
        : { payable: Math.max(0, await this.payable(this.prisma, source.partyId as string)) }),
      lines: source.lines.map((line) => ({
        productId: line.productId,
        productName: line.productName,
        batchId: line.batchId,
        batchNumber: line.batchNumber,
        quantity: line.quantity,
        returned: line.returned,
        /** The most that can be returned now. */
        maxQuantity: this.maxQuantity(type, line),
        inStock: line.inStock,
        unitValue: roundMoney(line.exactUnitValue),
        ...(canSeeCost ? { unitCost: line.unitCost } : {}),
      })),
    };
  }

  // ─── Request ─────────────────────────────────────────────────────────────

  /** Saves a return request as Pending. Stock and money do not change yet. */
  async create(dto: CreateReturnDto, user: AuthUser) {
    const type = TYPE_TO_DB[dto.type];
    this.assertCanUse(type, user);
    const isCustomer = type === 'CUSTOMER_RETURN';

    const seen = new Set<string>();
    for (const item of dto.items) {
      const key = `${item.productId}|${item.batchId}`;
      if (seen.has(key)) throw new BadRequestException('The same product and batch is entered twice.');
      seen.add(key);
      if (isCustomer && !item.condition) throw new BadRequestException('Select the condition of the returned units.');
      if (!isCustomer && item.condition) {
        throw new BadRequestException('Condition is only used for customer returns.');
      }
    }

    const id = await this.prisma.$transaction(
      async (tx) => {
        await this.lock(tx);

        const source = await this.loadSource(tx, type, dto.sourceId);
        const items = this.valueItems(source, dto.items);
        const resolution = RESOLUTION_TO_DB[dto.resolution];
        const refundMethod = resolution === 'REFUND' && dto.refundMethod ? METHOD_TO_DB[dto.refundMethod] : null;
        await this.check(tx, source, { items, value: this.totalValue(items), resolution, refundMethod });

        // Returns are never deleted, so the count always gives the next number (inside the lock).
        const count = await tx.return.count();
        const created = await tx.return.create({
          data: {
            returnNumber: `RET-${String(count + 1).padStart(4, '0')}`,
            type,
            saleId: isCustomer ? source.id : null,
            purchaseId: isCustomer ? null : source.id,
            reason: dto.reason,
            resolution,
            refundMethod,
            createdById: user.id,
            items: { create: items },
          },
        });
        return created.id;
      },
      { timeout: 20_000 },
    );

    return this.details(id, user);
  }

  // ─── Approve / reject ────────────────────────────────────────────────────

  /** Approves a pending return: every rule is checked again, then the reverse stock rows are written. */
  async approve(id: string, user: AuthUser) {
    await this.prisma.$transaction(
      async (tx) => {
        await this.lock(tx);
        const record = await this.pendingOrFail(tx, id, user, 'approved');
        const isCustomer = record.type === 'CUSTOMER_RETURN';

        // Stock, payments or the invoice may have changed since the request (this return itself is not counted).
        const source = await this.loadSource(tx, record.type, (record.saleId ?? record.purchaseId) as string, record.id);
        await this.check(tx, source, {
          items: record.items,
          value: this.totalValue(record.items),
          resolution: record.resolution,
          refundMethod: record.refundMethod,
        });
        if (record.refundMethod === 'CASH') await this.assertCashDayOpen(tx);

        const rows = record.items.flatMap((item): Prisma.InventoryTransactionCreateManyInput[] => {
          const row = {
            productId: item.productId,
            batchId: item.batchId,
            reference: record.returnNumber,
            recordedById: user.id,
          };
          if (!isCustomer) {
            return [
              {
                ...row,
                type: 'PURCHASE_RETURN' as const,
                quantity: -item.quantity,
                reason: `Returned to supplier (${source.reference}): ${record.reason}`,
              },
            ];
          }
          return [
            {
              ...row,
              type: 'CUSTOMER_RETURN' as const,
              quantity: item.quantity,
              reason: `Returned from ${source.reference}: ${record.reason}`,
            },
            // Damaged units are booked in and written off at once, so they never become sellable.
            ...(item.condition === 'DAMAGED'
              ? [
                  {
                    ...row,
                    type: 'DAMAGED' as const,
                    quantity: -item.quantity,
                    reason: `Damaged customer return (${record.returnNumber})`,
                  },
                ]
              : []),
          ];
        });
        await tx.inventoryTransaction.createMany({ data: rows });

        await tx.return.update({
          where: { id },
          data: { status: 'COMPLETED', completedById: user.id, completedAt: new Date() },
        });
      },
      { timeout: 20_000 },
    );

    return this.details(id, user);
  }

  /** Rejects a pending return. Nothing in stock or money changes, and the units can be returned again. */
  async reject(id: string, dto: RejectReturnDto, user: AuthUser) {
    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx);
      await this.pendingOrFail(tx, id, user, 'rejected');
      await tx.return.update({
        where: { id },
        data: { status: 'REJECTED', rejectedById: user.id, rejectedAt: new Date(), rejectReason: dto.reason },
      });
    });

    return this.details(id, user);
  }

  // ─── Rules ───────────────────────────────────────────────────────────────

  /** Rules checked when a return is requested and again when it is approved. */
  private async check(tx: Prisma.TransactionClient, source: Source, input: CheckInput) {
    const isCustomer = source.type === 'CUSTOMER_RETURN';

    for (const item of input.items) {
      const line = this.findLine(source, item);
      const returnable = line.quantity - line.returned;
      if (item.quantity > returnable) {
        throw new BadRequestException(
          returnable <= 0
            ? `${line.productName}, batch ${line.batchNumber}: everything has already been returned or is waiting for approval.`
            : `${line.productName}, batch ${line.batchNumber}: only ${returnable} unit(s) can still be returned.`,
        );
      }
      if (!isCustomer && item.quantity > line.inStock) {
        throw new BadRequestException(`Batch ${line.batchNumber} only has ${line.inStock} unit(s) in stock.`);
      }
    }

    if (input.resolution === 'REFUND') {
      if (!input.refundMethod) throw new BadRequestException('Select how the money is refunded.');
      if (isCustomer && input.value > source.refundable) {
        throw new BadRequestException(
          `Only Rs. ${formatMoney(source.refundable)} was paid on this invoice and can be refunded.` +
            (source.partyId ? " Use Credit to reduce the customer's credit balance instead." : ''),
        );
      }
    }

    if (input.resolution === 'CREDIT') {
      if (!source.partyId) {
        throw new BadRequestException('Walk-in sales have no credit account. Choose a refund instead.');
      }
      if (!isCustomer) {
        const payable = Math.max(0, await this.payable(tx, source.partyId));
        if (input.value > payable) {
          throw new BadRequestException(
            `The shop only owes this supplier Rs. ${formatMoney(payable)}. Choose a refund for this return.`,
          );
        }
      }
    }
  }

  /** Returned lines with their money value, ready to save. */
  private valueItems(source: Source, items: CreateReturnDto['items']) {
    const rows = items.map((item, index) => {
      const line = this.findLine(source, item);
      return {
        productId: line.productId,
        batchId: line.batchId,
        productName: line.productName,
        quantity: item.quantity,
        unitValue: roundMoney(line.exactUnitValue),
        unitCost: line.unitCost,
        value: roundMoney(item.quantity * line.exactUnitValue),
        condition: item.condition ? CONDITION_TO_DB[item.condition] : null,
        sortOrder: index,
      };
    });

    // Rounding: many small returns must never add up to more than the invoice, and the return
    // that brings back the last units gets exactly what is left (a difference of a few paisa).
    const left = roundMoney(source.goodsValue - source.returnedValue);
    const total = this.totalValue(rows);
    const unitsLeft = source.lines.reduce((sum, line) => sum + line.quantity - line.returned, 0);
    const unitsNow = rows.reduce((sum, row) => sum + row.quantity, 0);
    if (total > left || unitsNow === unitsLeft) {
      const last = rows[rows.length - 1];
      last.value = roundMoney(Math.max(0, last.value + left - total));
    }
    return rows;
  }

  /** The original sale or purchase with every line, or an error when it cannot be returned. */
  private async loadSource(db: Db, type: ReturnKind, sourceId: string, exceptReturnId?: string): Promise<Source> {
    const isCustomer = type === 'CUSTOMER_RETURN';
    const returns = await db.return.findMany({
      where: {
        ...(isCustomer ? { saleId: sourceId } : { purchaseId: sourceId }),
        status: { not: 'REJECTED' },
        ...(exceptReturnId ? { NOT: { id: exceptReturnId } } : {}),
      },
      include: { items: true },
    });
    const returnedItems = returns.flatMap((item) => item.items);
    const returnedUnits = (productId: string, batchId: string) =>
      returnedItems
        .filter((item) => item.productId === productId && item.batchId === batchId)
        .reduce((total, item) => total + item.quantity, 0);

    if (isCustomer) {
      const sale = await db.sale.findUnique({
        where: { id: sourceId },
        include: {
          items: {
            orderBy: { sortOrder: 'asc' },
            include: { allocations: { include: { batch: { select: { batchNumber: true } } } } },
          },
        },
      });
      if (!sale) throw new NotFoundException('Select the original sales invoice.');
      if (sale.status !== 'COMPLETED') throw new BadRequestException('Only completed sales can be returned.');

      const allocations = sale.items.flatMap((item) => item.allocations.map((part) => ({ item, part })));
      const stock = await this.batchStock(db, allocations.map(({ part }) => part.batchId));
      // The delivery fee of an online order (Module 23) is not part of the products' value, so it is not returned.
      const goodsValue = saleGoodsValue(sale);
      const subtotal = saleSubtotal(sale.items);
      const priceShare = subtotal > 0 ? goodsValue / subtotal : 1;
      const paid = sale.paymentMethod === 'CREDIT' ? Number(sale.paidAmount) : saleTotal(sale);
      const refunded = this.totalValue(
        returns.filter((item) => item.resolution === 'REFUND').flatMap((item) => item.items),
      );

      return {
        type,
        id: sale.id,
        reference: sale.invoiceNumber,
        partyId: sale.customerId,
        partyName: sale.customerName,
        lines: allocations.map(({ item, part }) => ({
          productId: item.productId,
          productName: item.productName,
          batchId: part.batchId,
          batchNumber: part.batch.batchNumber,
          quantity: part.quantity,
          returned: returnedUnits(item.productId, part.batchId),
          inStock: stock.get(part.batchId) ?? 0,
          exactUnitValue: Number(item.unitPrice) * priceShare,
          unitCost: Number(part.unitCost),
        })),
        goodsValue,
        returnedValue: this.totalValue(returnedItems),
        refundable: Math.max(0, roundMoney(paid - refunded)),
      };
    }

    const purchase = await db.purchase.findUnique({
      where: { id: sourceId },
      include: {
        supplier: { select: { name: true } },
        items: { orderBy: { sortOrder: 'asc' }, include: { product: { select: { name: true, packSize: true } } } },
      },
    });
    if (!purchase) throw new NotFoundException('Select the original purchase.');
    if (purchase.status !== 'RECEIVED') {
      throw new BadRequestException('Only received purchases can be returned to the supplier.');
    }

    // The invoice discount lowers the value of every unit. Freight and other costs are not returned.
    const subtotal = purchaseSubtotal(purchase.items);
    const goodsValue = roundMoney(Math.max(0, subtotal - Number(purchase.discount)));
    const priceShare = subtotal > 0 ? goodsValue / subtotal : 1;
    const received = purchase.items.flatMap((item) => (item.batchId ? [{ ...item, batchId: item.batchId }] : []));
    const stock = await this.batchStock(db, received.map((item) => item.batchId));

    return {
      type,
      id: purchase.id,
      reference: purchase.purchaseNumber,
      partyId: purchase.supplierId,
      partyName: purchase.supplier.name,
      lines: received.map((item) => ({
        productId: item.productId,
        productName: `${item.product.name} ${item.product.packSize}`,
        batchId: item.batchId,
        batchNumber: item.batchNumber,
        quantity: item.quantity,
        returned: returnedUnits(item.productId, item.batchId),
        inStock: stock.get(item.batchId) ?? 0,
        exactUnitValue: Number(item.unitCost) * priceShare,
        unitCost: Number(item.unitCost),
      })),
      goodsValue,
      returnedValue: this.totalValue(returnedItems),
      refundable: 0,
    };
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /**
   * The sales lock (also used by cancellations, credit payments and stock adjustments), then the
   * payments lock (supplier payments, cash-day closing). So stock, balances and the invoice
   * cannot change while a return is saved, and return numbers never clash.
   */
  private async lock(tx: Prisma.TransactionClient) {
    await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${SALES_LOCK}))`;
    await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${PAYMENTS_LOCK}))`;
  }

  /** Read inside the lock: someone may have approved or rejected it meanwhile. */
  private async pendingOrFail(tx: Prisma.TransactionClient, id: string, user: AuthUser, action: 'approved' | 'rejected') {
    const record = await tx.return.findUnique({ where: { id }, include: { items: true } });
    if (!record) throw new NotFoundException('Return not found.');
    this.assertCanUse(record.type, user);
    if (record.status !== 'PENDING') throw new BadRequestException(`Only pending returns can be ${action}.`);
    return record;
  }

  /** Same rule as sales and supplier payments: a closed cash day cannot change. */
  private async assertCashDayOpen(tx: Prisma.TransactionClient) {
    const today = todayIso();
    const closed = await tx.cashClosure.findUnique({ where: { closeDate: dateFromIso(today) }, select: { id: true } });
    if (closed) {
      throw new BadRequestException(
        `The cash day ${today} is already closed. Approve this cash refund on the next day.`,
      );
    }
  }

  /** Supplier returns show purchase costs, so they follow the Purchases permission. */
  private assertCanUse(type: ReturnKind, user: AuthUser) {
    if (type === 'SUPPLIER_RETURN' && !hasPermission(user.role, 'purchases.view')) {
      throw new ForbiddenException('You do not have permission to use supplier returns.');
    }
  }

  private findLine(source: Source, item: { productId: string; batchId: string }) {
    const line = source.lines.find((entry) => entry.productId === item.productId && entry.batchId === item.batchId);
    if (!line) {
      throw new BadRequestException(
        source.type === 'CUSTOMER_RETURN'
          ? 'This product and batch were not sold on this invoice.'
          : 'This product and batch were not received on this purchase.',
      );
    }
    return line;
  }

  /** A supplier return can only send back units that are still in the batch. */
  private maxQuantity(type: ReturnKind, line: SourceLine) {
    const returnable = line.quantity - line.returned;
    return Math.max(0, type === 'CUSTOMER_RETURN' ? returnable : Math.min(returnable, line.inStock));
  }

  /** Units in each batch now (sum of its stock ledger rows). */
  private async batchStock(db: Db, batchIds: string[]) {
    const sums = await db.inventoryTransaction.groupBy({
      by: ['batchId'],
      where: { batchId: { in: batchIds } },
      _sum: { quantity: true },
    });
    return new Map(sums.map((sum) => [sum.batchId, sum._sum.quantity ?? 0]));
  }

  private async payable(db: Db, supplierId: string) {
    return (await this.supplierPayments.currentPayables(db, [supplierId])).get(supplierId) ?? 0;
  }

  private totalValue(items: { value: number | Prisma.Decimal }[]) {
    return roundMoney(items.reduce((total, item) => total + Number(item.value), 0));
  }

  /** The words the frontend uses (ReturnRecord in data/returns/returns.ts), with the returned lines in `items`. */
  private toClient(record: ReturnRecord, user: AuthUser) {
    const canSeeCost = hasPermission(user.role, 'products.cost');
    const isCustomer = record.type === 'CUSTOMER_RETURN';

    return {
      id: record.id,
      returnNumber: record.returnNumber,
      type: TYPE_LABELS[record.type],
      status: STATUS_LABELS[record.status],
      /** Sale id (customer return) or purchase id (supplier return). */
      sourceId: (record.saleId ?? record.purchaseId) as string,
      /** INV-… or PUR-… */
      reference: (isCustomer ? record.sale?.invoiceNumber : record.purchase?.purchaseNumber) ?? '',
      /** Customer id or supplier id. Null for walk-in customers. */
      partyId: (isCustomer ? record.sale?.customerId : record.purchase?.supplierId) ?? null,
      partyName: (isCustomer ? record.sale?.customerName : record.purchase?.supplier.name) ?? '',
      items: record.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        productName: item.productName,
        productSku: item.product.sku,
        batchId: item.batchId,
        batchNumber: item.batch.batchNumber,
        quantity: item.quantity,
        unitValue: Number(item.unitValue),
        ...(canSeeCost ? { unitCost: Number(item.unitCost) } : {}),
        value: Number(item.value),
        ...(item.condition ? { condition: CONDITION_LABELS[item.condition] } : {}),
      })),
      totalQuantity: record.items.reduce((total, item) => total + item.quantity, 0),
      value: this.totalValue(record.items),
      reason: record.reason,
      resolution: RESOLUTION_LABELS[record.resolution],
      ...(record.refundMethod ? { refundMethod: METHOD_LABELS[record.refundMethod] } : {}),

      // Who did what, and when (local dates, as the screens show them).
      createdAt: localIsoDate(record.createdAt),
      createdBy: record.createdBy?.name ?? 'Unknown',
      ...(record.completedAt
        ? { completedAt: localIsoDate(record.completedAt), completedBy: record.completedBy?.name ?? 'Unknown' }
        : {}),
      ...(record.rejectedAt
        ? {
            rejectedAt: localIsoDate(record.rejectedAt),
            rejectedBy: record.rejectedBy?.name ?? 'Unknown',
            rejectReason: record.rejectReason ?? '',
          }
        : {}),
    };
  }
}