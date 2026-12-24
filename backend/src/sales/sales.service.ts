import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import { BatchesService } from '../batches/batches.service';
import type { AuthUser } from '../common/auth-user';
import { CreditLedgerService } from '../credit-ledger/credit-ledger.service';
import type { SalePaymentMethod, SaleStatus } from '../generated/prisma/enums';
import { Prisma } from '../generated/prisma/client';
import { reservedUnits } from '../orders/stock-reservation';
import { PAYMENTS_LOCK } from '../payments/payments.dates';
import { PrismaService } from '../prisma/prisma.service';
import { nextInvoiceNumber } from '../settings/invoice-number';
import { hasPermission } from '../users/permissions';
import type {
  CancelSaleDto,
  CreateSaleDto,
  ListSalesQuery,
  SalePaymentMethodLabel,
  SaleStatusLabel,
} from './dto/sales.dto';
import { roundMoney, saleCost, saleCreditAmount, saleSubtotal, saleTotal } from './sale-totals';

const METHOD_TO_DB: Record<SalePaymentMethodLabel, SalePaymentMethod> = {
  Cash: 'CASH',
  Bank: 'BANK',
  Card: 'CARD',
  Credit: 'CREDIT',
};
const METHOD_LABELS: Record<SalePaymentMethod, SalePaymentMethodLabel> = {
  CASH: 'Cash',
  BANK: 'Bank',
  CARD: 'Card',
  CREDIT: 'Credit',
};
const STATUS_TO_DB: Record<SaleStatusLabel, SaleStatus> = { Completed: 'COMPLETED', Cancelled: 'CANCELLED' };
const STATUS_LABELS: Record<SaleStatus, SaleStatusLabel> = { COMPLETED: 'Completed', CANCELLED: 'Cancelled' };

/** Same text as WALK_IN in the frontend (data/customers/customers.ts). */
export const WALK_IN = 'Walk-in customer';

const DEFAULT_LIST_LIMIT = 500;

/**
 * One sale at a time: invoice numbers never clash and two counters can never sell the same units.
 * Stock adjustments (Module 7) use the same lock, so a sale and an adjustment can never take the same units.
 */
export const SALES_LOCK = 'pos-sales-module-11';

/** Everything a sale response shows, loaded in one query. */
const saleInclude = {
  items: {
    orderBy: { sortOrder: 'asc' },
    include: {
      product: { select: { sku: true, packSize: true, unit: true } },
      allocations: { include: { batch: { select: { batchNumber: true, expiryDate: true } } } },
    },
  },
  customer: { select: { phone: true, area: true } },
  cashier: { select: { name: true } },
  cancelledBy: { select: { name: true } },
  onlineOrder: { select: { orderNumber: true } },
} satisfies Prisma.SaleInclude;

type SaleRecord = Prisma.SaleGetPayload<{ include: typeof saleInclude }>;

type SaleLineToWrite = {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  /** The batches the units come from (FEFO). */
  allocations: NonNullable<Awaited<ReturnType<BatchesService['allocateFefo']>>>;
};

/** What a delivered online order becomes a sale with (Module 23). */
type OrderSale = {
  orderNumber: string;
  customerName: string;
  deliveryFee: number;
  paymentMethod: SalePaymentMethod;
  lines: Omit<SaleLineToWrite, 'allocations'>[];
};

/**
 * Module 11 — POS & Sales.
 *
 * - Prices come from the product in the database; the cashier cannot change them.
 *   A discount on the whole sale covers price reductions.
 * - Completing a sale takes the stock at once from non-expired batches in FEFO order
 *   (earliest expiry first) and writes one SALE row per batch in the stock ledger.
 *   Expired batches are never sold, and a quantity above sellable stock is refused.
 *   Units reserved for open online orders (Module 22) are refused too.
 * - Credit (udhaar) sales need a real, active customer and must stay within the
 *   customer's credit limit. The unpaid part is what the credit ledger (Module 12) collects.
 * - Sales are never deleted. Cancelling (needs "sales.cancel") puts the stock back on the
 *   same batches with SALE_CANCELLED rows, and the credit amount no longer counts.
 * - A delivered online order (Module 23) becomes a sale too, with its delivery fee. That sale is
 *   reversed by returning the order, not by cancelling the sale.
 * - Cash cannot be taken or refunded on a cash day that is already closed (Module 13).
 *   Bank, card and unpaid credit sales do not touch the till, so they still work.
 * - Subtotal, total, cost and profit are calculated from the lines, never stored.
 *   Batch costs and profit are shown only to roles with "products.cost".
 */
@Injectable()
export class SalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly batches: BatchesService,
    private readonly creditLedger: CreditLedgerService,
  ) {}

  // ─── Read ────────────────────────────────────────────────────────────────

  /** Sales, newest first. */
  async list(query: ListSalesQuery, user: AuthUser) {
    const search = query.search;
    const sales = await this.prisma.sale.findMany({
      where: {
        ...(query.status ? { status: STATUS_TO_DB[query.status] } : {}),
        ...(query.paymentMethod ? { paymentMethod: METHOD_TO_DB[query.paymentMethod] } : {}),
        ...(query.customerId ? { customerId: query.customerId } : {}),
        ...(query.from || query.to
          ? {
              saleDate: {
                ...(query.from ? { gte: this.dateFromIso(query.from) } : {}),
                ...(query.to ? { lte: this.dateFromIso(query.to) } : {}),
              },
            }
          : {}),
        ...(search
          ? {
              OR: [
                { invoiceNumber: { contains: search, mode: 'insensitive' } },
                { customerName: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: saleInclude,
      orderBy: [{ createdAt: 'desc' }],
      take: query.limit ?? DEFAULT_LIST_LIMIT,
    });

    const canSeeCost = hasPermission(user.role, 'products.cost');
    return sales.map((sale) => this.toClient(sale, canSeeCost));
  }

  /** One sale: everything the printed receipt / invoice needs, with the shop name. */
  async details(id: string, user: AuthUser) {
    const sale = await this.findOrFail(id);
    const shop = await this.prisma.businessSetting.findUnique({ where: { id: 1 }, select: { shopName: true } });
    return {
      ...this.toClient(sale, hasPermission(user.role, 'products.cost')),
      shopName: shop?.shopName ?? null,
    };
  }

  // ─── Complete a sale ─────────────────────────────────────────────────────

  async create(dto: CreateSaleDto, user: AuthUser) {
    const isCredit = dto.paymentMethod === 'Credit';
    const today = this.todayIso();

    // The same product twice in the cart counts as one line.
    const quantities = new Map<string, number>();
    for (const line of dto.lines) quantities.set(line.productId, (quantities.get(line.productId) ?? 0) + line.quantity);

    const products = await this.prisma.product.findMany({
      where: { id: { in: [...quantities.keys()] } },
      select: { id: true, name: true, packSize: true, sellingPrice: true, status: true },
    });
    const productById = new Map(products.map((product) => [product.id, product]));

    const lines = [...quantities.entries()].map(([productId, quantity]) => {
      const product = productById.get(productId);
      if (!product) throw new BadRequestException('One of the products in the cart was not found.');
      if (product.status !== 'ACTIVE') {
        throw new BadRequestException(`${product.name} ${product.packSize} is inactive and cannot be sold.`);
      }
      return { product, quantity, unitPrice: Number(product.sellingPrice) };
    });

    const subtotal = saleSubtotal(lines);
    const discount = dto.discount ?? 0;
    if (discount > subtotal) throw new BadRequestException('Discount cannot be negative or more than the subtotal.');
    const total = roundMoney(subtotal - discount);

    // Customer: optional for cash / bank / card, required (and active) for credit.
    const customer = dto.customerId
      ? await this.prisma.customer.findUnique({
          where: { id: dto.customerId },
          select: { id: true, name: true, status: true, creditLimit: true },
        })
      : null;
    if (dto.customerId && !customer) throw new NotFoundException('Customer not found.');
    if (customer && customer.status !== 'ACTIVE') throw new BadRequestException('This customer is inactive.');
    if (isCredit && !customer) throw new BadRequestException('Credit sales need a real customer, not walk-in.');

    const paidAmount = isCredit ? (dto.paidNow ?? 0) : total;
    if (isCredit) {
      if (paidAmount >= total) {
        throw new BadRequestException('Amount paid now must be zero or more and less than the total.');
      }
      if (dto.dueDate && dto.dueDate < today) throw new BadRequestException('Due date cannot be in the past.');
    }

    const saleId = await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${SALES_LOCK}))`;

        // Cash taken at the counter cannot go into a day that is already closed.
        if (this.tillCash(dto.paymentMethod, paidAmount) > 0) await this.assertCashDayOpen(tx, today);

        // Credit limit, checked inside the lock so two credit sales cannot pass it together.
        if (isCredit && customer) {
          const limit = Number(customer.creditLimit);
          const balance = await this.creditBalance(tx, customer.id);
          const newBalance = roundMoney(balance + total - paidAmount);
          if (newBalance > limit) {
            throw new BadRequestException(
              limit <= 0
                ? 'This customer is not allowed credit (credit limit is 0).'
                : `Credit limit exceeded: balance would be Rs. ${this.money(newBalance)} (limit Rs. ${this.money(limit)}).`,
            );
          }
        }

        // Units reserved for open online orders (Module 22) cannot be sold at the counter.
        const reserved = await reservedUnits(tx, [...quantities.keys()]);

        // Stock: FEFO from non-expired batches. Refuses quantities above sellable stock.
        const allocated: { line: (typeof lines)[number]; allocations: NonNullable<Awaited<ReturnType<BatchesService['allocateFefo']>>> }[] = [];
        for (const line of lines) {
          const allocations = await this.batches.allocateFefo(line.product.id, line.quantity, tx);
          if (!allocations) {
            const stock = await this.batches.getProductStock(line.product.id, tx);
            throw new BadRequestException(
              `Not enough sellable stock for ${line.product.name} ${line.product.packSize}: ${stock.sellable} available.` +
                (stock.expired > 0 ? ' Expired batches cannot be sold.' : ''),
            );
          }

          const held = reserved.get(line.product.id) ?? 0;
          if (held > 0) {
            const { sellable } = await this.batches.getProductStock(line.product.id, tx);
            if (line.quantity > sellable - held) {
              throw new BadRequestException(
                `Only ${Math.max(0, sellable - held)} units of ${line.product.name} ${line.product.packSize} available (${held} reserved for online orders).`,
              );
            }
          }
          allocated.push({ line, allocations });
        }

        const sale = await this.writeSale(
          tx,
          {
            saleDate: this.dateFromIso(today),
            customerId: customer?.id ?? null,
            customerName: customer?.name ?? WALK_IN,
            discount,
            paymentMethod: METHOD_TO_DB[dto.paymentMethod],
            paidAmount,
            dueDate: isCredit && dto.dueDate ? this.dateFromIso(dto.dueDate) : null,
            notes: dto.notes || null,
          },
          allocated.map(({ line, allocations }) => ({
            productId: line.product.id,
            productName: `${line.product.name} ${line.product.packSize}`,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            allocations,
          })),
          user,
        );

        return sale.id;
      },
      { timeout: 20_000 },
    );

    return this.details(saleId, user);
  }

  // ─── Cancel ──────────────────────────────────────────────────────────────

  /**
   * Cancels a completed sale with reverse entries: the stock goes back to the same
   * batches (SALE_CANCELLED rows) and the credit amount stops counting. Nothing is deleted.
   */
  async cancel(id: string, dto: CancelSaleDto, user: AuthUser) {
    await this.findOrFail(id);

    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${SALES_LOCK}))`;

      await this.cancelInTransaction(tx, id, dto.reason, user);
    });

    return this.details(id, user);
  }

  // ─── Online orders (Module 23) ───────────────────────────────────────────

  /**
   * The sale of a delivered online order: the prices and delivery fee the customer agreed to, paid
   * in full. Its units were reserved, so they are taken without the reservation check of a POS sale.
   * Call it inside a transaction that holds SALES_LOCK.
   */
  async createFromOrder(tx: Prisma.TransactionClient, order: OrderSale, user: AuthUser) {
    const today = this.todayIso();
    const paidAmount = saleTotal({ items: order.lines, discount: 0, deliveryFee: order.deliveryFee });
    if (this.tillCash(METHOD_LABELS[order.paymentMethod], paidAmount) > 0) await this.assertCashDayOpen(tx, today);

    const lines: SaleLineToWrite[] = [];
    for (const line of order.lines) {
      const allocations = await this.batches.allocateFefo(line.productId, line.quantity, tx);
      if (!allocations) {
        const { sellable } = await this.batches.getProductStock(line.productId, tx);
        throw new BadRequestException(`Not enough sellable stock for ${line.productName}: ${sellable} available.`);
      }
      lines.push({ ...line, allocations });
    }

    return this.writeSale(
      tx,
      {
        saleDate: this.dateFromIso(today),
        customerName: order.customerName,
        deliveryFee: order.deliveryFee,
        paymentMethod: order.paymentMethod,
        paidAmount,
        notes: `Online order ${order.orderNumber}`,
      },
      lines,
      user,
    );
  }

  /**
   * The steps of cancel(), also used when a delivered online order comes back (fromOrder).
   * Call it inside a transaction that holds SALES_LOCK.
   */
  async cancelInTransaction(
    tx: Prisma.TransactionClient,
    id: string,
    reason: string,
    user: AuthUser,
    fromOrder = false,
  ) {
    // Read again inside the lock: someone may have cancelled it meanwhile.
    const sale = await tx.sale.findUniqueOrThrow({
      where: { id },
      include: { items: { include: { allocations: true } }, onlineOrder: { select: { orderNumber: true } } },
    });
    if (sale.status !== 'COMPLETED') throw new BadRequestException('Only completed sales can be cancelled.');
    if (sale.onlineOrder && !fromOrder) {
      throw new BadRequestException(
        `This sale came from online order ${sale.onlineOrder.orderNumber}. Mark the order Returned in Online Orders instead.`,
      );
    }

    // Returned items (Module 14) would come back to stock, and be paid back, twice.
    const returns = await tx.return.count({ where: { saleId: id, status: { not: 'REJECTED' } } });
    if (returns > 0) {
      throw new BadRequestException(
        'This invoice has returns. Handle the remaining items with a customer return instead of cancelling.',
      );
    }

    // The refund leaves the till today, so today's cash day must still be open.
    const paid = sale.paymentMethod === 'CREDIT' ? Number(sale.paidAmount) : saleTotal(sale);
    if (this.tillCash(METHOD_LABELS[sale.paymentMethod], paid) > 0) await this.assertCashDayOpen(tx, this.todayIso());

    await tx.inventoryTransaction.createMany({
      data: sale.items.flatMap((item) =>
        item.allocations.map((part) => ({
          type: 'SALE_CANCELLED' as const,
          productId: item.productId,
          batchId: part.batchId,
          quantity: part.quantity,
          reference: sale.invoiceNumber,
          reason: reason,
          recordedById: user.id,
        })),
      ),
    });

    await tx.sale.update({
      where: { id },
      data: { status: 'CANCELLED', cancelledById: user.id, cancelledAt: new Date(), cancelReason: reason },
    });
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /** Saves the sale with its invoice number, and takes the units out of the chosen batches. */
  private async writeSale(
    tx: Prisma.TransactionClient,
    data: Omit<Prisma.SaleUncheckedCreateInput, 'invoiceNumber' | 'cashierId' | 'items'>,
    lines: SaleLineToWrite[],
    user: AuthUser,
  ) {
    // Prefix and numbering come from Settings (Module 24). Safe here: only one sale runs at a time (SALES_LOCK).
    const invoiceNumber = await nextInvoiceNumber(tx);

    const sale = await tx.sale.create({
      data: {
        ...data,
        invoiceNumber,
        cashierId: user.id,
        items: {
          create: lines.map((line, index) => ({
            productId: line.productId,
            productName: line.productName,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            sortOrder: index,
            allocations: {
              create: line.allocations.map((part) => ({
                batchId: part.batchId,
                quantity: part.quantity,
                unitCost: part.unitCost,
              })),
            },
          })),
        },
      },
    });

    // One SALE row per batch used: stock out (negative).
    await tx.inventoryTransaction.createMany({
      data: lines.flatMap((line) =>
        line.allocations.map((part) => ({
          type: 'SALE' as const,
          productId: line.productId,
          batchId: part.batchId,
          quantity: -part.quantity,
          reference: invoiceNumber,
          recordedById: user.id,
        })),
      ),
    });

    return sale;
  }

  /** Unpaid credit of one customer: credit sales + opening balance − payments (Module 12 credit ledger). */
  private async creditBalance(db: Prisma.TransactionClient, customerId: string) {
    const balances = await this.creditLedger.balances([customerId], db);
    return balances.get(customerId)?.balance ?? 0;
  }

  /** Cash that goes in or out of the till: cash sales, and the part of a credit sale paid at the counter. */
  private tillCash(method: SalePaymentMethodLabel, paid: number) {
    return method === 'Cash' || method === 'Credit' ? paid : 0;
  }

  /**
   * Same rule as supplier payments (Module 13): a closed cash day cannot change.
   * Uses the cash-closing lock, so a sale can never slip in while the day is being closed.
   */
  private async assertCashDayOpen(tx: Prisma.TransactionClient, date: string) {
    await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${PAYMENTS_LOCK}))`;
    const closed = await tx.cashClosure.findUnique({
      where: { closeDate: this.dateFromIso(date) },
      select: { id: true },
    });
    if (closed) {
      throw new BadRequestException(
        `The cash day ${date} is already closed. Cash cannot be taken or refunded until the next day.`,
      );
    }
  }

  private async findOrFail(id: string) {
    const sale = await this.prisma.sale.findUnique({ where: { id }, include: saleInclude });
    if (!sale) throw new NotFoundException('Sale not found.');
    return sale;
  }

  /** The shape the frontend uses (Sale in data/sales/sales.ts), plus totals and receipt details. */
  private toClient(sale: SaleRecord, canSeeCost: boolean) {
    const subtotal = saleSubtotal(sale.items);
    const total = saleTotal(sale);
    const cost = saleCost(sale.items);

    return {
      id: sale.id,
      invoiceNumber: sale.invoiceNumber,
      date: this.isoFromDate(sale.saleDate),
      /** Local time of the sale, "14:05". */
      time: this.localTime(sale.createdAt),
      customerId: sale.customerId,
      customerName: sale.customerName,
      ...(sale.customer ? { customerPhone: sale.customer.phone, customerArea: sale.customer.area } : {}),
      items: sale.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        name: item.productName,
        productSku: item.product.sku,
        productUnit: item.product.unit,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        lineTotal: roundMoney(item.quantity * Number(item.unitPrice)),
        /** Batches the stock came from (FEFO). Unit cost only for roles with "products.cost". */
        allocations: item.allocations.map((part) => ({
          batchId: part.batchId,
          batchNumber: part.batch.batchNumber,
          expiryDate: this.isoFromDate(part.batch.expiryDate),
          quantity: part.quantity,
          ...(canSeeCost ? { unitCost: Number(part.unitCost) } : {}),
        })),
      })),
      discount: Number(sale.discount),
      /** Online orders only (Module 23). */
      ...(Number(sale.deliveryFee) > 0 ? { deliveryFee: Number(sale.deliveryFee) } : {}),
      ...(sale.onlineOrder ? { orderNumber: sale.onlineOrder.orderNumber } : {}),
      paymentMethod: METHOD_LABELS[sale.paymentMethod],
      paidAmount: Number(sale.paidAmount),
      ...(sale.dueDate ? { dueDate: this.isoFromDate(sale.dueDate) } : {}),
      status: STATUS_LABELS[sale.status],
      ...(sale.notes ? { notes: sale.notes } : {}),

      // Calculated, never stored.
      subtotal,
      total,
      /** Put on the customer's credit ledger (credit sales only). */
      creditAmount: saleCreditAmount(sale),
      totalQuantity: sale.items.reduce((sum, item) => sum + item.quantity, 0),
      ...(canSeeCost ? { cost, grossProfit: roundMoney(total - cost) } : {}),

      cashier: sale.cashier?.name ?? null,
      ...(sale.cancelledAt ? { cancelledAt: sale.cancelledAt.toISOString() } : {}),
      ...(sale.cancelledBy ? { cancelledBy: sale.cancelledBy.name } : {}),
      ...(sale.cancelReason ? { cancelReason: sale.cancelReason } : {}),
      createdAt: sale.createdAt.toISOString(),
    };
  }

  private money(value: number) {
    return value.toLocaleString('en-PK', { maximumFractionDigits: 2 });
  }

  /** Today as YYYY-MM-DD in the server's local time zone (the shop's time zone), as in Module 6. */
  private todayIso() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  /** "14:05" in the server's local time zone. */
  private localTime(date: Date) {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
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