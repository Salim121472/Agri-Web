import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import { BatchesService } from '../batches/batches.service';
import type { AuthUser } from '../common/auth-user';
import type {
  FulfillmentType,
  OnlineOrderStatus,
  OnlinePaymentMethod,
  OnlinePaymentStatus,
} from '../generated/prisma/enums';
import { Prisma } from '../generated/prisma/client';
import { localDayRange, localIsoDate, localTime, roundMoney } from '../payments/payments.dates';
import { PrismaService } from '../prisma/prisma.service';
import { ProductsService } from '../products/products.service';
import { SALES_LOCK } from '../sales/sales.service';
import type {
  CancelOrderDto,
  FulfillmentLabel,
  ListOrdersQuery,
  OrderPaymentMethodLabel,
  OrderStatusLabel,
  PlaceOrderDto,
  TrackOrderDto,
} from './dto/orders.dto';
import { OPEN_ORDER_STATUSES, reservedUnits } from './stock-reservation';

export const STATUS_LABELS: Record<OnlineOrderStatus, OrderStatusLabel> = {
  PENDING: 'Pending',
  CONFIRMED: 'Confirmed',
  PREPARING: 'Preparing',
  READY_FOR_PICKUP: 'Ready for Pickup',
  SHIPPED: 'Shipped',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  RETURNED: 'Returned',
};
const FULFILLMENT_LABELS: Record<FulfillmentType, FulfillmentLabel> = { PICKUP: 'Pickup', DELIVERY: 'Delivery' };
const METHOD_LABELS: Record<OnlinePaymentMethod, OrderPaymentMethodLabel> = {
  COD: 'COD',
  BANK_TRANSFER: 'Bank Transfer',
  ONLINE: 'Online',
};
const METHOD_TO_DB: Record<OrderPaymentMethodLabel, OnlinePaymentMethod> = {
  COD: 'COD',
  'Bank Transfer': 'BANK_TRANSFER',
  Online: 'ONLINE',
};
const PAYMENT_STATUS_LABELS: Record<OnlinePaymentStatus, 'Unpaid' | 'Paid' | 'Refunded'> = {
  UNPAID: 'Unpaid',
  PAID: 'Paid',
  REFUNDED: 'Refunded',
};


/** Orders need no account, so one phone number cannot reserve the whole shop. */
const MAX_WAITING_ORDERS = 5;

const DEFAULT_LIST_LIMIT = 500;

const orderInclude = {
  items: { orderBy: { sortOrder: 'asc' } },
  events: { orderBy: { createdAt: 'asc' }, include: { user: { select: { name: true } } } },
  sale: { select: { invoiceNumber: true } },
} satisfies Prisma.OnlineOrderInclude;

type OrderRecord = Prisma.OnlineOrderGetPayload<{ include: typeof orderInclude }>;

/**
 * Module 22 — Cart & Online Orders.
 *
 * - Customers order without an account. The cart itself stays in the customer's browser.
 * - Only products of the public website can be ordered, at the price in the database.
 * - An open order reserves its units (see stock-reservation.ts). Placing an order uses the same
 *   lock as a POS sale, so a customer and a cashier can never both get the last unit.
 * - The stock ledger does not change here: units leave their batches when the order is handed
 *   over. Confirming, packing, shipping, delivery and payment: see fulfillment.service.ts (Module 23).
 * - Orders are never deleted. Every open order can be cancelled with a reason, also a shipped one
 *   that the customer refused. That frees the reserved units.
 * - Customers find an order with its number and their phone number, and never see staff names.
 */
@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly products: ProductsService,
    private readonly batches: BatchesService,
  ) {}

  // ─── Customers ───────────────────────────────────────────────────────────

  async place(dto: PlaceOrderDto) {
    // The same product twice in the cart counts as one line.
    const quantities = new Map<string, number>();
    for (const item of dto.items) quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);

    const publicProducts = new Map((await this.products.listPublic({})).map((product) => [product.id, product]));
    const lines = [...quantities].map(([productId, quantity]) => {
      const product = publicProducts.get(productId);
      if (!product) {
        throw new BadRequestException('A product in your cart is no longer available. Please remove it and try again.');
      }
      return { productId, quantity, productName: `${product.name} ${product.pack}`, unitPrice: product.price };
    });

    const phoneNormalized = this.normalizePhone(dto.phone);
    const order = await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${SALES_LOCK}))`;

        const waiting = await tx.onlineOrder.count({ where: { phoneNormalized, status: 'PENDING' } });
        if (waiting >= MAX_WAITING_ORDERS) {
          throw new BadRequestException(
            `You already have ${waiting} orders waiting for confirmation. Please contact the shop to change them.`,
          );
        }

        // Checked inside the lock: nobody can take the units between this check and the order.
        const reserved = await reservedUnits(tx, [...quantities.keys()]);
        for (const line of lines) {
          const { sellable } = await this.batches.getProductStock(line.productId, tx);
          const available = Math.max(0, sellable - (reserved.get(line.productId) ?? 0));
          if (line.quantity > available) throw new BadRequestException(await this.stockMessage(tx, line.productName, available));
        }

        // Orders are never deleted, so the count always gives a new number.
        const orderNumber = `ORD-${String((await tx.onlineOrder.count()) + 1).padStart(5, '0')}`;
        return tx.onlineOrder.create({
          data: {
            orderNumber,
            customerName: dto.customerName,
            phone: dto.phone,
            phoneNormalized,
            email: dto.email ?? null,
            fulfillment: dto.fulfillment === 'Delivery' ? 'DELIVERY' : 'PICKUP',
            address: dto.fulfillment === 'Delivery' ? dto.address : null,
            paymentMethod: METHOD_TO_DB[dto.paymentMethod],
            notes: dto.notes ?? null,
            items: { create: lines.map((line, index) => ({ ...line, sortOrder: index })) },
            events: { create: { event: 'Order placed' } },
          },
          include: orderInclude,
        });
      },
      { timeout: 20_000 },
    );

    return this.toCustomer(order);
  }

  /** The same answer for a wrong number and a wrong phone, so nobody can find out which orders exist. */
  async track(dto: TrackOrderDto) {
    const order = await this.prisma.onlineOrder.findFirst({
      where: { orderNumber: dto.orderNumber, phoneNormalized: this.normalizePhone(dto.phone) },
      include: orderInclude,
    });
    if (!order) throw new NotFoundException('No order found with this order number and phone number.');
    return this.toCustomer(order);
  }

  // ─── Staff ───────────────────────────────────────────────────────────────

  /** Newest first. */
  async list(query: ListOrdersQuery) {
    if (query.from && query.to && query.from > query.to) {
      throw new BadRequestException('From date cannot be later than To date.');
    }

    const search = query.search;
    const digits = search && /^[+\d\s()-]+$/.test(search) ? this.normalizePhone(search) : '';
    const { start, end } = localDayRange(query.from ?? '2000-01-01', query.to ?? '9999-12-30');

    const orders = await this.prisma.onlineOrder.findMany({
      where: {
        createdAt: { gte: start, lt: end },
        ...(query.status ? { status: this.statusToDb(query.status) } : {}),
        ...(search
          ? {
              OR: [
                { orderNumber: { contains: search, mode: 'insensitive' } },
                { customerName: { contains: search, mode: 'insensitive' } },
                ...(digits ? [{ phoneNormalized: { contains: digits } }] : []),
              ],
            }
          : {}),
      },
      include: orderInclude,
      orderBy: { createdAt: 'desc' },
      take: query.limit ?? DEFAULT_LIST_LIMIT,
    });
    return orders.map((order) => this.toClient(order));
  }

  async details(id: string) {
    const order = await this.prisma.onlineOrder.findUnique({ where: { id }, include: orderInclude });
    if (!order) throw new NotFoundException('Order not found.');
    return this.toClient(order);
  }

  /** Reserved units of every product that has some, for the stock figures at the POS. */
  async reservedStock() {
    const reserved = await reservedUnits(this.prisma);
    return [...reserved].map(([productId, quantity]) => ({ productId, reserved: quantity }));
  }

  async cancel(id: string, dto: CancelOrderDto, user: AuthUser) {
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${SALES_LOCK}))`;

      const order = await tx.onlineOrder.findUnique({ where: { id }, select: { status: true, paymentStatus: true } });
      if (!order) throw new NotFoundException('Order not found.');
      if (!OPEN_ORDER_STATUSES.includes(order.status)) {
        throw new BadRequestException(`An order that is ${STATUS_LABELS[order.status]} cannot be cancelled.`);
      }

      // A bank transfer or online payment that already arrived has to go back.
      const wasPaid = order.paymentStatus === 'PAID';
      await tx.onlineOrder.update({
        where: { id },
        data: {
          status: 'CANCELLED',
          cancelReason: dto.reason,
          ...(wasPaid ? { paymentStatus: 'REFUNDED' } : {}),
          events: {
            create: {
              event: 'Cancelled',
              note: wasPaid ? `${dto.reason} · payment to be refunded` : dto.reason,
              userId: user.id,
            },
          },
        },
      });
    });
    return this.details(id);
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /** Names the exact quantity only when the Owner shows exact stock on the website (Settings, Module 24). */
  private async stockMessage(tx: Prisma.TransactionClient, productName: string, available: number) {
    if (available === 0) return `${productName} is out of stock. Please remove it from your cart.`;

    const settings = await tx.businessSetting.findUnique({ where: { id: 1 }, select: { publicStockDisplay: true } });
    return settings?.publicStockDisplay === 'EXACT'
      ? `Only ${available} of ${productName} can be ordered right now. Please reduce the quantity.`
      : `We do not have that many of ${productName} right now. Please reduce the quantity.`;
  }

  /** "+92 300 1234567" and "0300-1234567" → "03001234567" */
  private normalizePhone(phone: string) {
    return phone.replace(/\D/g, '').replace(/^(0092|92)(?=\d{10}$)/, '0');
  }

  private statusToDb(label: OrderStatusLabel) {
    return (Object.keys(STATUS_LABELS) as OnlineOrderStatus[]).find((key) => STATUS_LABELS[key] === label);
  }

  /** The shape the frontend uses (OnlineOrder in data/orders/orders.ts), plus the totals. */
  private toClient(order: OrderRecord) {
    const items = order.items.map((item) => ({
      productId: item.productId,
      productName: item.productName,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
    }));
    const subtotal = roundMoney(items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0));
    const deliveryFee = Number(order.deliveryFee);

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      phone: order.phone,
      ...(order.email ? { email: order.email } : {}),
      ...(order.address ? { address: order.address } : {}),
      /** Shop's local date. */
      date: localIsoDate(order.createdAt),
      fulfillment: FULFILLMENT_LABELS[order.fulfillment],
      paymentMethod: METHOD_LABELS[order.paymentMethod],
      paymentStatus: PAYMENT_STATUS_LABELS[order.paymentStatus],
      status: STATUS_LABELS[order.status],
      items,
      deliveryFee,
      ...(order.notes ? { notes: order.notes } : {}),
      ...(order.paymentReference ? { paymentReference: order.paymentReference } : {}),
      packed: order.packed,
      ...(order.courier ? { courier: order.courier } : {}),
      ...(order.trackingReference ? { trackingReference: order.trackingReference } : {}),
      /** The sale of a delivered order. */
      ...(order.saleId ? { saleId: order.saleId, invoiceNumber: order.sale?.invoiceNumber } : {}),
      ...(order.cancelReason ? { cancelReason: order.cancelReason } : {}),
      /** Oldest first, in the shop's local time. */
      history: order.events.map((event) => ({
        at: `${localIsoDate(event.createdAt)}T${localTime(event.createdAt)}:00`,
        event: event.event,
        by: event.userId ? (event.user?.name ?? 'Unknown') : 'Customer (website)',
        ...(event.note ? { note: event.note } : {}),
      })),

      // Calculated, never stored.
      subtotal,
      total: roundMoney(subtotal + deliveryFee),
    };
  }

  /** What the customer sees: the same order without the names of the staff and the bank reference. */
  private toCustomer(order: OrderRecord) {
    const { paymentReference: _reference, saleId: _saleId, ...client } = this.toClient(order);
    return {
      ...client,
      history: client.history.map(({ note, ...entry }, index) => ({
        ...entry,
        ...(note && entry.event !== 'Payment received' ? { note } : {}),
        by: order.events[index].event === 'Order placed' ? 'You' : 'Shop',
      })),
    };
  }
}