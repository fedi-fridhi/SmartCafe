import { Controller, Get, Param, ParseIntPipe, Patch, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { NotificationsService } from './notifications.service.js';

@Controller('notifications')
@UseGuards(JwtCookieGuard, RolesGuard)
@Roles('gerant')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}
  @Get() list() { return this.notifications.listManager(); }
  @Get('unread-count') unread() {return this.notifications.unreadCount(null);}
  @Patch('read-all') readAll() {return this.notifications.markAllRead(null);}
  @Patch(':id/read') read(@Param('id', ParseIntPipe) id: number) { return this.notifications.markRead(id, null); }
}

@Controller('barista/notifications')
@UseGuards(JwtCookieGuard, RolesGuard)
@Roles('barista')
export class BaristaNotificationsController {
  constructor(private readonly notifications: NotificationsService) {}
  @Get() list() { return this.notifications.listBarista(); }
  @Get('unread-count') unread() { return this.notifications.unreadCount(null, 'barista'); }
  @Patch('read-all') readAll() { return this.notifications.markAllRead(null, 'barista'); }
  @Patch(':id/read') read(@Param('id', ParseIntPipe) id: number) { return this.notifications.markRead(id, null, 'barista'); }
}

@Controller('client/notifications')
@UseGuards(JwtCookieGuard, RolesGuard)
@Roles('client')
export class ClientNotificationsController {
  constructor(private readonly notifications: NotificationsService) {}
  private userId(req: Request): number { return (req as Request & { user: { id: number } }).user.id; }
  @Get() list(@Req() req: Request) { return this.notifications.listClient(this.userId(req)); }
  @Get('unread-count') unread(@Req() req:Request) {return this.notifications.unreadCount(this.userId(req));}
  @Patch('read-all') readAll(@Req() req:Request) {return this.notifications.markAllRead(this.userId(req));}
  @Patch(':id/read') read(@Param('id', ParseIntPipe) id: number, @Req() req: Request) { return this.notifications.markRead(id, this.userId(req)); }
}
