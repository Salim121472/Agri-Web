import { PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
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
  ValidateNested,
} from 'class-validator';

/*
 * Request bodies and query strings for /api/purchases (Module 9).
 * Unknown fields are rejected (see main.ts). Field names match the frontend
 * Purchase and PurchaseItem (data/purchases/purchases.ts), so the form can send its values as they are.
 * The purchase number (PUR-000001) is given by the API, so it is not sent.
 */

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** "" (cleared in the form) → not sent. */
const emptyToUndefined = ({ value }: { value: unknown }) => (value === '' ? undefined : value);

/** Same status words as the frontend. */
export const PURCHASE_STATUSES = ['Draft', 'Received', 'Cancelled'] as const;
export type PurchaseStatusLabel = (typeof PURCHASE_STATUSES)[number];

export const PAYMENT_STATUSES = ['Unpaid', 'Partial', 'Paid'] as const;
export type PaymentStatusLabel = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_METHODS = ['Cash', 'Bank', 'Card'] as const;
export type PaymentMethodLabel = (typeof PAYMENT_METHODS)[number];

const INVOICE_PATH = /^$|^\/files\/purchases\/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_AMOUNT = 99_999_999.99;
const MAX_LINES = 100;

// ─── Purchase line ───────────────────────────────────────────────────────────

/** One product line on the supplier invoice, with the batch details printed on the pack. */
export class PurchaseItemDto {
  @IsUUID('all', { message: 'Select a product.' })
  productId: string;

  /** Whole units of the product's pack. */
  @IsInt({ message: 'Quantity must be a whole number above zero.' })
  @Min(1, { message: 'Quantity must be a whole number above zero.' })
  @Max(1_000_000)
  quantity: number;

  /** Cost of one unit on this invoice. */
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Enter a valid unit cost.' })
  @Min(0, { message: 'Unit cost cannot be negative.' })
  @Max(MAX_AMOUNT)
  unitCost: number;

  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Enter the batch number.' })
  @MaxLength(60)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9\-_./ ]*$/, { message: 'Batch number may only use letters, numbers, spaces and - _ . /' })
  batchNumber: string;

  /** YYYY-MM-DD. Empty = not known. */
  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(DATE_ONLY, { message: 'Manufacturing date must look like 2026-05-31.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid manufacturing date.' })
  manufacturingDate?: string;

  /** YYYY-MM-DD. */
  @Matches(DATE_ONLY, { message: 'Expiry date must look like 2027-05-31.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid expiry date.' })
  expiryDate: string;
}

// ─── New / edit draft ────────────────────────────────────────────────────────

/**
 * POST /api/purchases — save a new purchase as a Draft (no stock yet).
 * Receiving it (POST /api/purchases/:id/receive) adds the stock.
 */
export class CreatePurchaseDto {
  @IsUUID('all', { message: 'Select a supplier.' })
  supplierId: string;

  /** YYYY-MM-DD, the date on the supplier invoice. */
  @Matches(DATE_ONLY, { message: 'Invoice date must look like 2026-10-07.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid invoice date.' })
  invoiceDate: string;

  /** The supplier's own invoice number. */
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Enter the supplier invoice number.' })
  @MaxLength(60)
  supplierInvoice: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Add at least one product.' })
  @ArrayMaxSize(MAX_LINES, { message: `A purchase can have up to ${MAX_LINES} lines.` })
  @ValidateNested({ each: true })
  @Type(() => PurchaseItemDto)
  items: PurchaseItemDto[];

  /** Discount on the whole invoice. Default 0. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Enter a valid discount.' })
  @Min(0, { message: 'Discount cannot be negative.' })
  @Max(MAX_AMOUNT)
  discount?: number;

  /** Freight, loading and other costs on the invoice. Default 0. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Enter valid additional costs.' })
  @Min(0, { message: 'Additional costs cannot be negative.' })
  @Max(MAX_AMOUNT)
  additionalCosts?: number;

  /** Paid to the supplier when the invoice was recorded. Default 0. Later payments are in Payments (Module 13). */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Enter a valid amount paid.' })
  @Min(0, { message: 'Amount paid cannot be negative.' })
  @Max(MAX_AMOUNT)
  paidAmount?: number;

  /** How the amount paid was paid. Default Bank (same as the frontend form). */
  @IsOptional()
  @IsIn(PAYMENT_METHODS, { message: `Payment method must be one of: ${PAYMENT_METHODS.join(', ')}.` })
  paymentMethod?: PaymentMethodLabel;

  /** Empty = none. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  notes?: string;

  /** Path of the supplier invoice image or PDF, from POST /api/files/purchases. Empty = none. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Matches(INVOICE_PATH, { message: 'Upload the invoice file first.' })
  invoiceAttachmentUrl?: string;
}

/**
 * PATCH /api/purchases/:id — edit a Draft (send only the fields that change).
 * When `items` is sent, it replaces all lines. Received or cancelled purchases cannot be edited.
 */
export class UpdatePurchaseDto extends PartialType(CreatePurchaseDto) {}

/** POST /api/purchases/:id/cancel — optional reason. Only drafts can be cancelled. */
export class CancelPurchaseDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  reason?: string;
}

// ─── List ────────────────────────────────────────────────────────────────────

/** GET /api/purchases?search=&status=&paymentStatus=&supplierId=&productId=&from=&to= — all optional. */
export class ListPurchasesQuery {
  /** Purchase number, supplier invoice number or supplier name. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsIn(PURCHASE_STATUSES, { message: `Status must be one of: ${PURCHASE_STATUSES.join(', ')}.` })
  status?: PurchaseStatusLabel;

  @IsOptional()
  @IsIn(PAYMENT_STATUSES, { message: `Payment status must be one of: ${PAYMENT_STATUSES.join(', ')}.` })
  paymentStatus?: PaymentStatusLabel;

  @IsOptional()
  @IsUUID('all', { message: 'Choose a valid supplier.' })
  supplierId?: string;

  /** Purchases that have this product on one of their lines. */
  @IsOptional()
  @IsUUID('all', { message: 'Choose a valid product.' })
  productId?: string;

  /** Invoice date from (YYYY-MM-DD), included. */
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'from must look like 2026-10-01.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid from date.' })
  from?: string;

  /** Invoice date to (YYYY-MM-DD), included. */
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'to must look like 2026-10-31.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid to date.' })
  to?: string;
}