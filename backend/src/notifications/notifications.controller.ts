import { Controller, Delete, Get, Param, ParseIntPipe, Patch, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { NotificationsService } from './notifications.service.js';

@Controller('notifications')
@UseGuards(JwtCookieGuard, RolesGuard)
@Roles('gerant')
export class NotificationsController {
 constructor(private readonly notifications: NotificationsService){}
 @Get() list(@Req() req:Request & {user:{id:number}}){return this.notifications.listFor(req.user.id,'gerant');}
 @Get('unread-count') unread(@Req() req:Request & {user:{id:number}}){return this.notifications.countFor(req.user.id,'gerant');}
 @Patch('read-all') readAll(@Req() req:Request & {user:{id:number}}){return this.notifications.changeFor(req.user.id,'gerant','read');}
 @Patch(':id/read') read(@Param('id',ParseIntPipe) id:number,@Req() req:Request & {user:{id:number}}){return this.notifications.changeFor(req.user.id,'gerant','read',id);}
 @Delete('read') deleteRead(@Req() req:Request & {user:{id:number}}){return this.notifications.changeFor(req.user.id,'gerant','delete-read');}
 @Delete() deleteAll(@Req() req:Request & {user:{id:number}}){return this.notifications.changeFor(req.user.id,'gerant','delete');}
 @Delete(':id') deleteOne(@Param('id',ParseIntPipe) id:number,@Req() req:Request & {user:{id:number}}){return this.notifications.changeFor(req.user.id,'gerant','delete',id);}
}
@Controller('barista/notifications')
@UseGuards(JwtCookieGuard, RolesGuard)
@Roles('barista')
export class BaristaNotificationsController {
 constructor(private readonly notifications: NotificationsService){}
 @Get() list(@Req() req:Request & {user:{id:number}}){return this.notifications.listFor(req.user.id,'barista');}
 @Get('unread-count') unread(@Req() req:Request & {user:{id:number}}){return this.notifications.countFor(req.user.id,'barista');}
 @Patch('read-all') readAll(@Req() req:Request & {user:{id:number}}){return this.notifications.changeFor(req.user.id,'barista','read');}
 @Patch(':id/read') read(@Param('id',ParseIntPipe) id:number,@Req() req:Request & {user:{id:number}}){return this.notifications.changeFor(req.user.id,'barista','read',id);}
 @Delete('read') deleteRead(@Req() req:Request & {user:{id:number}}){return this.notifications.changeFor(req.user.id,'barista','delete-read');}
 @Delete() deleteAll(@Req() req:Request & {user:{id:number}}){return this.notifications.changeFor(req.user.id,'barista','delete');}
 @Delete(':id') deleteOne(@Param('id',ParseIntPipe) id:number,@Req() req:Request & {user:{id:number}}){return this.notifications.changeFor(req.user.id,'barista','delete',id);}
}
@Controller('client/notifications')
@UseGuards(JwtCookieGuard, RolesGuard)
@Roles('client')
export class ClientNotificationsController {
 constructor(private readonly notifications: NotificationsService){}
 @Get() list(@Req() req:Request & {user:{id:number}}){return this.notifications.listFor(req.user.id,'client');}
 @Get('unread-count') unread(@Req() req:Request & {user:{id:number}}){return this.notifications.countFor(req.user.id,'client');}
 @Patch('read-all') readAll(@Req() req:Request & {user:{id:number}}){return this.notifications.changeFor(req.user.id,'client','read');}
 @Patch(':id/read') read(@Param('id',ParseIntPipe) id:number,@Req() req:Request & {user:{id:number}}){return this.notifications.changeFor(req.user.id,'client','read',id);}
 @Delete('read') deleteRead(@Req() req:Request & {user:{id:number}}){return this.notifications.changeFor(req.user.id,'client','delete-read');}
 @Delete() deleteAll(@Req() req:Request & {user:{id:number}}){return this.notifications.changeFor(req.user.id,'client','delete');}
 @Delete(':id') deleteOne(@Param('id',ParseIntPipe) id:number,@Req() req:Request & {user:{id:number}}){return this.notifications.changeFor(req.user.id,'client','delete',id);}
}
@Controller('serveur/notifications')
@UseGuards(JwtCookieGuard, RolesGuard)
@Roles('serveur')
export class ServerNotificationsController {
 constructor(private readonly notifications: NotificationsService){}
 @Get() list(@Req() req:Request & {user:{id:number}}){return this.notifications.listFor(req.user.id,'serveur');}
 @Get('unread-count') unread(@Req() req:Request & {user:{id:number}}){return this.notifications.countFor(req.user.id,'serveur');}
 @Patch('read-all') readAll(@Req() req:Request & {user:{id:number}}){return this.notifications.changeFor(req.user.id,'serveur','read');}
 @Patch(':id/read') read(@Param('id',ParseIntPipe) id:number,@Req() req:Request & {user:{id:number}}){return this.notifications.changeFor(req.user.id,'serveur','read',id);}
 @Delete('read') deleteRead(@Req() req:Request & {user:{id:number}}){return this.notifications.changeFor(req.user.id,'serveur','delete-read');}
 @Delete() deleteAll(@Req() req:Request & {user:{id:number}}){return this.notifications.changeFor(req.user.id,'serveur','delete');}
 @Delete(':id') deleteOne(@Param('id',ParseIntPipe) id:number,@Req() req:Request & {user:{id:number}}){return this.notifications.changeFor(req.user.id,'serveur','delete',id);}
}
