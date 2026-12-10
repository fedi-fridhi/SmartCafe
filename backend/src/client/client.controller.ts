import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { OrdersService } from '../orders/orders.service.js';
import { ReservationsService } from '../reservations/reservations.service.js';
import { ClaimReservationDto } from './dto/claim-reservation.dto.js';

@Controller('client')
@UseGuards(JwtCookieGuard, RolesGuard)
@Roles('client')
export class ClientController {
  constructor(
    private readonly reservations: ReservationsService,
    private readonly orders: OrdersService,
  ) {}

  @Get('reservations')
  getReservations(@Req() req: Request) {
    return this.reservations.findForClient(this.userId(req));
  }

  @Get('reservations/:reference')
  getReservationByReference(@Param('reference') reference: string, @Req() req: Request) {
    return this.reservations.findClientByReference(this.userId(req), reference);
  }

  @Patch('reservations/:id/cancel')
  cancelReservation(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    return this.reservations.cancelForClient(id, this.userId(req));
  }

  @Post('reservations/claim')
  claimReservation(@Body() dto: ClaimReservationDto, @Req() req: Request) {
    return this.reservations.claimForClient(this.userId(req), dto.visitorName, dto.code);
  }

  @Get('orders')
  getOrders(@Req() req: Request) {
    return this.orders.findForClient(this.userId(req));
  }

  private userId(req: Request): number {
    return (req as Request & { user: { id: number } }).user.id;
  }
}
