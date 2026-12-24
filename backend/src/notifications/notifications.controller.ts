import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { ListNotificationsQuery, UpdatePreferencesDto } from './dto/notifications.dto';
import { NotificationsService } from './notifications.service';

/**
 * Module 18 — Notifications & Alerts. All routes start with /api/notifications.
 * Every route needs "notifications.view" (every role has it). Which alerts are in the inbox
 * depends on the role (see NotificationsService). Read marks and preferences belong to the user.
 */
@RequirePermissions('notifications.view')
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  /** GET /api/notifications?status=&type= — current alerts, newest first. */
  @Get()
  list(@Query() query: ListNotificationsQuery, @CurrentUser() user: AuthUser) {
    return this.notifications.list(query, user);
  }

  /** GET /api/notifications/unread-count — for the bell in the header. */
  @Get('unread-count')
  unreadCount(@CurrentUser() user: AuthUser) {
    return this.notifications.unreadCount(user);
  }

  /** GET /api/notifications/preferences — my alert settings. */
  @Get('preferences')
  preferences(@CurrentUser() user: AuthUser) {
    return this.notifications.preferences(user);
  }

  /** PATCH /api/notifications/preferences — change my alert settings. */
  @Patch('preferences')
  updatePreferences(@Body() dto: UpdatePreferencesDto, @CurrentUser() user: AuthUser) {
    return this.notifications.updatePreferences(dto, user);
  }

  /** POST /api/notifications/read-all — mark every alert as read. */
  @HttpCode(200)
  @Post('read-all')
  markAllRead(@CurrentUser() user: AuthUser) {
    return this.notifications.markAllRead(user);
  }

  /** POST /api/notifications/:id/read — mark one alert as read. Answers with the updated inbox. */
  @HttpCode(200)
  @Post(':id/read')
  markRead(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.notifications.markRead(id, user);
  }
}