import { Injectable, Logger } from '@nestjs/common';

import type { RequestMeta } from '../common/auth-user';
import { Prisma } from '../generated/prisma/client';
import type { SecurityEventType } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';

type LogInput = {
  type: SecurityEventType;
  userId?: string | null;
  email?: string | null;
  meta?: RequestMeta;
  details?: Prisma.InputJsonValue;
};

/** Saves important account events (sign-ins, lockouts, password and MFA changes, forced logouts). */
@Injectable()
export class SecurityEventsService {
  private readonly logger = new Logger('SecurityEvents');

  constructor(private readonly prisma: PrismaService) {}

  async log(input: LogInput) {
    try {
      await this.prisma.securityEvent.create({
        data: {
          type: input.type,
          userId: input.userId ?? null,
          email: input.email ?? null,
          ipAddress: input.meta?.ipAddress ?? null,
          userAgent: input.meta?.userAgent ?? null,
          details: input.details,
        },
      });
    } catch (error) {
      // A logging failure must never block the user's action.
      this.logger.error(`Could not save security event ${input.type}`, error as Error);
    }
  }

  /** Newest first. Owner only (see controller). */
  list(params: { take: number; skip: number; userId?: string; type?: SecurityEventType }) {
    const where: Prisma.SecurityEventWhereInput = {
      userId: params.userId,
      type: params.type,
    };

    return this.prisma.$transaction([
      this.prisma.securityEvent.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: params.take,
        skip: params.skip,
        include: { user: { select: { name: true, email: true } } },
      }),
      this.prisma.securityEvent.count({ where }),
    ]);
  }
}