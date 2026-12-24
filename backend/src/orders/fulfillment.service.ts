import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import { BatchesService } from '../batches/batches.service';
import type { AuthUser } from '../common/auth-user';
import type { OnlineOrderStatus, OnlinePaymentMethod, SalePaymentMethod } from '../generated/prisma/enums';
import { Prisma } from '../generated/prisma/client';
import { formatMoney } from '../payments/payments.dates';
import { PrismaService } from '../prisma/prisma.service';
import { SALES_LOCK, SalesService } from '../sales/sales.service';
import type {
  NextStatusLabel,
  PackOrderDto,
  RecordOrderPaymentDto,
  ReturnOrderDto,
  UpdateOrderStatusDto,
} from './dto/orders.dto';
import { OrdersService, STATUS_LABELS } from './orders.service';
import { OPEN_ORDER_STATUSES, reservedUnits } from './stock-reservation';

const STATUS_TO_DB: Record<NextStatusLabel, OnlineOrderStatus> = {
  Confirmed: 'CONFIRMED',
  Preparing: 'PREPARING',
  'Ready for Pickup': 'READY_FOR_PICKUP',
  Shipped: 'SHIPPED',
  Delivered: 'DELIVERED',
};

/** How the money of a delivered order appears in Payments & Cash. */
const SALE_METHODS: Record<OnlinePaymentMethod, SalePaymentMethod> = { COD: 'CASH', BANK_TRANSFER: 'BANK', ONLINE: 'CARD' };

type OrderWithItems = Prisma.OnlineOrderGetPayload<{ include: { items: true } }>;
type OrderChange = { data: Prisma.OnlineOrderUncheckedUpdateInput; note?: string };

/**
 * Module 23 — Order Fulfillment & Delivery: what happens after a customer placed an order.
 *
 *   Pickup:   Pending → Confirmed → Preparing → Ready for Pickup → Delivered
 *   Delivery: Pending → Confirmed → Preparing → Shipped → Delivered
 *
 * - Confirming checks the stock again and sets the final delivery fee.
 * - An order leaves "Preparing" only when it is ticked as packed. Shipping needs the courier and
 *   the tracking reference.
 * - Bank transfers and online payments must have arrived before the goods are handed over.
 * - Delivered: the order becomes a sale (Module 11). Now the units leave their batches (earliest
 *   expiry first), the reservation ends and the money appears in Payments & Cash.
 * - Returned: that sale is cancelled. The units go back to the same batches and the whole amount
 *   is refunded. When only some items come back, use a customer return (Module 14) instead.
 * - Every step is written to the status history with the name of the staff member.
 * - All changes use the lock of the POS, so two people can never do the same step twice.
 */
@Injectable()
export class FulfillmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
    private readonly batches: BatchesService,
    private readonly sales: SalesService,
  ) {}

  async updateStatus(id: string, dto: UpdateOrderStatusDto, user: AuthUser) {
    return this.change(id, dto.status, user, async (tx, order) => {
      const next = STATUS_TO_DB[dto.status];
      if (next !== this.nextStatus(order)) {
        throw new BadRequestException(`An order that is ${STATUS_LABELS[order.status]} cannot be marked ${dto.status}.`);
      }

      const { data, note } = await this.stepDetails(tx, next, order, dto, user);
      return { data: { ...data, status: next }, note };
    });
  }

  async setPacked(id: string, dto: PackOrderDto, user: AuthUser) {
    return this.change(id, dto.packed ? 'Picked & packed' : 'Packing undone', user, async (_tx, order) => {
      if (order.status !== 'PREPARING') throw new BadRequestException('Only an order that is being prepared can be packed.');
      if (order.packed === dto.packed) return null;
      return { data: { packed: dto.packed } };
    });
  }

  async recordPayment(id: string, dto: RecordOrderPaymentDto, user: AuthUser) {
    return this.change(id, 'Payment received', user, async (_tx, order) => {
      if (order.paymentMethod === 'COD') {
        throw new BadRequestException('Cash on delivery is collected when the order is delivered.');
      }
      if (order.paymentStatus !== 'UNPAID' || !OPEN_ORDER_STATUSES.includes(order.status)) {
        throw new BadRequestException('This order is not waiting for payment.');
      }
      return { data: { paymentStatus: 'PAID', paymentReference: dto.reference }, note: dto.reference };
    });
  }

  async returnOrder(id: string, dto: ReturnOrderDto, user: AuthUser) {
    return this.change(id, 'Returned', user, async (tx, order) => {
      if (order.status !== 'DELIVERED' || !order.saleId) {
        throw new BadRequestException('Only a delivered order can be returned.');
      }
      await this.sales.cancelInTransaction(tx, order.saleId, `Online order ${order.orderNumber} returned: ${dto.reason}`, user, true);
      return { data: { status: 'RETURNED', paymentStatus: 'REFUNDED', cancelReason: dto.reason }, note: dto.reason };
    });
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /** Reads the order inside the lock, runs the step and saves it with one line of status history. */
  private async change(
    id: string,
    event: string,
    user: AuthUser,
    step: (tx: Prisma.TransactionClient, order: OrderWithItems) => Promise<OrderChange | null>,
  ) {
    await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${SALES_LOCK}))`;

        const order = await tx.onlineOrder.findUnique({
          where: { id },
          include: { items: { orderBy: { sortOrder: 'asc' } } },
        });
        if (!order) throw new NotFoundException('Order not found.');

        const change = await step(tx, order);
        if (!change) return;

        await tx.onlineOrder.update({ where: { id }, data: change.data });
        await tx.onlineOrderEvent.create({ data: { orderId: id, event, note: change.note, userId: user.id } });
      },
      { timeout: 20_000 },
    );
    return this.orders.details(id);
  }

  private nextStatus(order: OrderWithItems): OnlineOrderStatus | null {
    switch (order.status) {
      case 'PENDING':
        return 'CONFIRMED';
      case 'CONFIRMED':
        return 'PREPARING';
      case 'PREPARING':
        return order.fulfillment === 'PICKUP' ? 'READY_FOR_PICKUP' : 'SHIPPED';
      case 'READY_FOR_PICKUP':
      case 'SHIPPED':
        return 'DELIVERED';
      default:
        return null;
    }
  }

  /** The rules of each step, and what it saves besides the new status. */
  private async stepDetails(
    tx: Prisma.TransactionClient,
    next: OnlineOrderStatus,
    order: OrderWithItems,
    dto: UpdateOrderStatusDto,
    user: AuthUser,
  ): Promise<OrderChange> {
    if (next === 'CONFIRMED') {
      await this.assertStock(tx, order);
      if (order.fulfillment === 'PICKUP') return { data: {} };
      if (dto.deliveryFee === undefined) throw new BadRequestException('Enter the delivery fee.');
      return { data: { deliveryFee: dto.deliveryFee }, note: `Delivery fee Rs. ${formatMoney(dto.deliveryFee)}` };
    }

    if ((next === 'READY_FOR_PICKUP' || next === 'SHIPPED') && !order.packed) {
      throw new BadRequestException('Tick the picking & packing checklist first.');
    }

    if (next === 'SHIPPED') {
      const { courier, trackingReference } = dto;
      if (!courier || !trackingReference) {
        throw new BadRequestException('Enter the courier and tracking reference before shipping.');
      }
      return { data: { courier, trackingReference }, note: `${courier} · ${trackingReference}` };
    }

    if (next === 'DELIVERED') {
      if (order.paymentMethod !== 'COD' && order.paymentStatus !== 'PAID') {
        throw new BadRequestException("Record the customer's payment before marking this order delivered.");
      }
      const sale = await this.sales.createFromOrder(
        tx,
        {
          orderNumber: order.orderNumber,
          customerName: order.customerName,
          deliveryFee: Number(order.deliveryFee),
          paymentMethod: SALE_METHODS[order.paymentMethod],
          lines: order.items.map(({ productId, productName, quantity, unitPrice }) => ({
            productId,
            productName,
            quantity,
            unitPrice: Number(unitPrice),
          })),
        },
        user,
      );
      return { data: { saleId: sale.id, paymentStatus: 'PAID' }, note: `Invoice ${sale.invoiceNumber}` };
    }

    return { data: {} };
  }

  /** Units can be damaged or expire after the customer ordered. Units reserved for other orders do not count. */
  private async assertStock(tx: Prisma.TransactionClient, order: OrderWithItems) {
    const reserved = await reservedUnits(tx, order.items.map((item) => item.productId));
    for (const item of order.items) {
      const { sellable } = await this.batches.getProductStock(item.productId, tx);
      const forOthers = (reserved.get(item.productId) ?? 0) - item.quantity;
      const available = Math.max(0, sellable - forOthers);
      if (item.quantity > available) {
        throw new BadRequestException(
          `Only ${available} of ${item.productName} available. Contact the customer or cancel the order.`,
        );
      }
    }
  }
}