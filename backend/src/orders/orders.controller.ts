import { BadRequestException, Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { ForbiddenException, NotFoundException, StreamableFile } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { tablePerformance } from './table-performance.js';
import { receiptPdf } from './receipt-pdf.js';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto.js';
import { RecordPaymentDto } from './dto/record-payment.dto.js';
import { OrdersService } from './orders.service.js';
import { GuestTrackDto } from './dto/guest-track.dto.js';
import { checkGuestAttempts } from '../shared/guest-rate-limit.js';

@Controller('orders')
export class OrdersController {
  constructor(private readonly service: OrdersService, private readonly db:DataSource) {}
  @Get('kitchen') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('barista','serveur','gerant')
  kitchen() { return this.service.kitchen(); }
  @Get('table-performance') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('gerant')
  performance(@Query('from') from:string,@Query('to') to:string) { return tablePerformance(this.db,from,to); }
  @Post('guest')
  createGuest(@Body() dto: CreateOrderDto, @Req() req:Request) { checkGuestAttempts('guest-order-create',req.ip ?? 'unknown',30); return this.service.create(dto, null, null); }
  @Post('guest/track')
  trackGuest(@Body() dto: GuestTrackDto, @Req() req: Request) {
    checkGuestAttempts('order', req.ip ?? req.socket.remoteAddress ?? 'unknown');
    return this.service.trackGuestOrder(dto.guestName, dto.trackingToken);
  }
  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant')
  @Get('revenue')
  revenue(@Query('date') date: string, @Query('shift') shift: string = 'jour') {
    if (!['jour', 'matin', 'nuit'].includes(shift)) throw new BadRequestException('Shift invalide');
    return this.service.revenueForShift(date, shift as 'jour' | 'matin' | 'nuit');
  }
  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant', 'serveur')
  @Get() findAll() { return this.service.findAll(); }
  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('client', 'serveur', 'gerant')
  @Post() create(@Body() dto: CreateOrderDto, @Req() req: Request) {
    const user = (req as Request & { user?: { id: number; role: string } }).user;
    return this.service.create(dto, user?.id ?? null, user?.role ?? null);
  }
  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant','serveur','client')
  @Get(':id/receipts/:paymentId/pdf')
  async download(@Param('id',ParseIntPipe) id:number,@Param('paymentId',ParseIntPipe) paymentId:number,@Req() req:Request & {user:{id:number;role:string}}) {
    const order = await this.service.getReceipt(id,req.user.id,req.user.role);
    const payment = order.payments.find(p=>p.id===paymentId && p.kind==='payment');
    if (!payment) throw new NotFoundException('Reçu introuvable');
    return new StreamableFile(receiptPdf(order,payment),{type:'application/pdf',disposition:'attachment; filename="SC-R-'+paymentId+'.pdf"'});
  }

  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant', 'serveur', 'client')
  @Get(':id/receipt') getReceipt(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    const user = (req as Request & {user: {id: number; role: string}}).user;
    return this.service.getReceipt(id, user.id, user.role);
  }
  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant', 'serveur','barista')
  @Patch(':id/status') updateStatus(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateOrderStatusDto, @Req() req:Request & {user:{role:string}}) { if (req.user.role==='barista' && !['acceptee','en_preparation','prete'].includes(dto.status)) throw new ForbiddenException('Action réservée au service en salle'); return this.service.updateStatus(id, dto.status); }
  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant', 'serveur')
  @Post(':id/payments') recordPayment(@Param('id', ParseIntPipe) id: number, @Body() dto: RecordPaymentDto, @Req() req: Request) {
    return this.service.recordPayment(id, (req as Request & { user: { id: number } }).user.id, dto.method, dto.amount, dto.requestKey, dto.tip);
  }
  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant')
  @Post(':id/refund') refund(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    return this.service.recordFullRefund(id, (req as Request & { user: { id: number } }).user.id);
  }
}
