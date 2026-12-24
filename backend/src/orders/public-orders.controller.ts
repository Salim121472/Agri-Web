import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';

import { Public } from '../common/decorators';
import { PlaceOrderDto, TrackOrderDto } from './dto/orders.dto';
import { OrdersService } from './orders.service';

/** Per IP address and minute: enough for real customers, too slow for fake orders or guessing phone numbers. */
const PLACE_THROTTLE = { default: { limit: 5, ttl: 60_000 } };
const TRACK_THROTTLE = { default: { limit: 10, ttl: 60_000 } };

/** Module 22 — Orders from the website. No sign-in needed. */
@Controller('public/orders')
export class PublicOrdersController {
  constructor(private readonly orders: OrdersService) {}

  /** POST /api/public/orders — place an order. Answers with the order and its number. */
  @Public()
  @Throttle(PLACE_THROTTLE)
  @Post()
  place(@Body() dto: PlaceOrderDto) {
    return this.orders.place(dto);
  }

  /** POST /api/public/orders/track — find an order with its number and the phone number used for it. */
  @Public()
  @Throttle(TRACK_THROTTLE)
  @HttpCode(200)
  @Post('track')
  track(@Body() dto: TrackOrderDto) {
    return this.orders.track(dto);
  }
}