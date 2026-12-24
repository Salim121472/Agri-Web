import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

/*
 * Request bodies and query strings for /api/public/orders and /api/orders (Module 22).
 * Unknown fields are rejected (see main.ts). Names and words match the frontend
 * (OnlineOrder in data/orders/orders.ts).
 *
 * Prices are NOT sent: the API uses the product's selling price from the database.
 */

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const trimToUndefined = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || undefined : value);
const toInt = ({ value }: { value: unknown }) => (typeof value === 'string' && value !== '' ? Number(value) : value);

export const FULFILLMENT_LABELS = ['Pickup', 'Delivery'] as const;
export type FulfillmentLabel = (typeof FULFILLMENT_LABELS)[number];

export const ORDER_PAYMENT_METHODS = ['COD', 'Bank Transfer', 'Online'] as const;
export type OrderPaymentMethodLabel = (typeof ORDER_PAYMENT_METHODS)[number];

export const ORDER_STATUSES = [
  'Pending',
  'Confirmed',
  'Preparing',
  'Ready for Pickup',
  'Shipped',
  'Delivered',
  'Cancelled',
  'Returned',
] as const;
export type OrderStatusLabel = (typeof ORDER_STATUSES)[number];

const PHONE = /^\+?[0-9\s()-]{7,20}$/;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
/** Same limits as the cart on the website. */
const MAX_LINES = 50;
const MAX_QUANTITY = 999;

// ─── Place an order (website) ────────────────────────────────────────────────

export class OrderLineDto {
  @IsUUID('all', { message: 'Select a product.' })
  productId: string;

  @IsInt({ message: 'Quantities must be whole numbers.' })
  @Min(1, { message: 'Quantities must be 1 or more.' })
  @Max(MAX_QUANTITY, { message: `You can order up to ${MAX_QUANTITY} units of one product.` })
  quantity: number;
}

/** POST /api/public/orders — the form on the cart page. */
export class PlaceOrderDto {
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: 'Please enter your full name.' })
  @MaxLength(150)
  customerName: string;

  @Transform(trim)
  @IsString()
  @Matches(PHONE, { message: 'Please enter a valid phone number.' })
  phone: string;

  /** Empty = none. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() || undefined : value))
  @IsString()
  @MaxLength(254)
  @Matches(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, { message: 'Please enter a valid email address or leave it empty.' })
  email?: string;

  @IsIn(FULFILLMENT_LABELS, { message: 'Choose store pickup or delivery.' })
  fulfillment: FulfillmentLabel;

  /** Required for delivery. Not used for pickup. */
  @ValidateIf((order: PlaceOrderDto) => order.fulfillment === 'Delivery')
  @Transform(trim)
  @IsString({ message: 'Please enter a complete delivery address.' })
  @MinLength(10, { message: 'Please enter a complete delivery address.' })
  @MaxLength(500)
  address?: string;

  @IsIn(ORDER_PAYMENT_METHODS, { message: `Payment method must be one of: ${ORDER_PAYMENT_METHODS.join(', ')}.` })
  paymentMethod: OrderPaymentMethodLabel;

  /** Empty = none. */
  @IsOptional()
  @Transform(trimToUndefined)
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsArray({ message: 'Your cart is empty.' })
  @ArrayMinSize(1, { message: 'Your cart is empty.' })
  @ArrayMaxSize(MAX_LINES, { message: `An order can have up to ${MAX_LINES} products.` })
  @ValidateNested({ each: true })
  @Type(() => OrderLineDto)
  items: OrderLineDto[];
}

/** POST /api/public/orders/track. A POST, so the phone number is never part of an address or a server log. */
export class TrackOrderDto {
  /** e.g. "ORD-00001" */
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @IsNotEmpty({ message: 'Enter your order number.' })
  @MaxLength(20)
  orderNumber: string;

  /** The phone number used for the order. */
  @Transform(trim)
  @IsString()
  @Matches(PHONE, { message: 'Please enter a valid phone number.' })
  phone: string;
}

// ─── Staff ───────────────────────────────────────────────────────────────────

/** GET /api/orders?search=&status=&from=&to=&limit= — all optional. */
export class ListOrdersQuery {
  /** Order number, customer name or phone. */
  @IsOptional()
  @Transform(trimToUndefined)
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @Transform(trimToUndefined)
  @IsIn(ORDER_STATUSES, { message: `Status must be one of: ${ORDER_STATUSES.join(', ')}.` })
  status?: OrderStatusLabel;

  /** Order date from (YYYY-MM-DD), included. */
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'from must look like 2026-12-01.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid from date.' })
  from?: string;

  /** Order date to (YYYY-MM-DD), included. */
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'to must look like 2026-12-31.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid to date.' })
  to?: string;

  /** Newest first, at most this many (default 500). */
  @IsOptional()
  @Transform(toInt)
  @IsInt({ message: 'limit must be a whole number.' })
  @Min(1)
  @Max(5000)
  limit?: number;
}

/** POST /api/orders/:id/cancel */
export class CancelOrderDto {
  /** The customer sees this reason on the tracking page. */
  @Transform(trim)
  @IsString({ message: 'Please enter a clear reason.' })
  @MinLength(5, { message: 'Please enter a clear reason.' })
  @MaxLength(500)
  reason: string;
}

// ─── Fulfillment (Module 23) ─────────────────────────────────────────────────

/** Cancelling and returning have their own routes, because they need a reason. */
export const NEXT_STATUSES = ['Confirmed', 'Preparing', 'Ready for Pickup', 'Shipped', 'Delivered'] as const;
export type NextStatusLabel = (typeof NEXT_STATUSES)[number];

/** POST /api/orders/:id/status. The screen sends all its fields; only those of the chosen step are used. */
export class UpdateOrderStatusDto {
  @IsIn(NEXT_STATUSES, { message: `Status must be one of: ${NEXT_STATUSES.join(', ')}.` })
  status: NextStatusLabel;

  /** Confirming a delivery order: the final delivery fee. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Enter a valid delivery fee.' })
  @Min(0, { message: 'Delivery fee cannot be negative.' })
  @Max(1_000_000)
  deliveryFee?: number;

  /** Shipping: who brings the parcel. */
  @IsOptional()
  @Transform(trimToUndefined)
  @IsString()
  @MaxLength(100)
  courier?: string;

  /** Shipping: the courier's number. The customer sees it on the tracking page. */
  @IsOptional()
  @Transform(trimToUndefined)
  @IsString()
  @MaxLength(100)
  trackingReference?: string;
}

/** POST /api/orders/:id/packed */
export class PackOrderDto {
  @IsBoolean({ message: 'packed must be true or false.' })
  packed: boolean;
}

/** POST /api/orders/:id/payment */
export class RecordOrderPaymentDto {
  @Transform(trim)
  @IsString({ message: 'Enter the bank or payment reference.' })
  @MinLength(3, { message: 'Enter the bank or payment reference.' })
  @MaxLength(100)
  reference: string;
}

/** POST /api/orders/:id/return — the customer sees the reason, as for a cancelled order. */
export class ReturnOrderDto extends CancelOrderDto {}