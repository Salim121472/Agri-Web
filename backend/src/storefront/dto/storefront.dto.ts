import { IsOptional, IsUUID } from 'class-validator';

/*
 * Query strings for /api/public/storefront (Module 20). Unknown fields are rejected (see main.ts).
 * There are no request bodies: the public website only reads.
 */

/** GET /api/public/storefront/stock?productId= */
export class PublicStockQuery {
  /** One product (product page). Not sent = every public product (homepage, shop). */
  @IsOptional()
  @IsUUID('all', { message: 'Choose a valid product.' })
  productId?: string;
}