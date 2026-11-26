import { Controller, Get, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

import { Roles } from '../common/decorators';
import { SecurityEventType } from '../generated/prisma/enums';
import { SecurityEventsService } from './security-events.service';

class ListSecurityEventsQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  take = 50;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  skip = 0;

  @IsOptional()
  @IsUUID()
  userId?: string;

  @IsOptional()
  @IsEnum(SecurityEventType)
  type?: SecurityEventType;
}

@Controller('security-events')
export class SecurityEventsController {
  constructor(private readonly events: SecurityEventsService) {}

  /** GET /api/security-events?take=50&skip=0&userId=&type= — Owner only. */
  @Get()
  @Roles('OWNER')
  async list(@Query() query: ListSecurityEventsQuery) {
    const [items, total] = await this.events.list(query);
    return { items, total, take: query.take, skip: query.skip };
  }
}