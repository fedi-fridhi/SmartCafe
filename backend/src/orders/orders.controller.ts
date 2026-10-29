import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { OptionalJwtCookieGuard } from '../auth/optional-jwt-cookie.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto.js';
import { OrdersService } from './orders.service.js';

@Controller('orders')
export class OrdersController {
  constructor(private readonly service: OrdersService) {}
  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant', 'serveur')
  @Get() findAll() { return this.service.findAll(); }
  @UseGuards(OptionalJwtCookieGuard)
  @Post() create(@Body() dto: CreateOrderDto, @Req() req: Request) {
    const user = (req as Request & { user?: { id: number } }).user;
    return this.service.create(dto, user?.id ?? null);
  }
  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant', 'serveur')
  @Patch(':id/status') updateStatus(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateOrderStatusDto) { return this.service.updateStatus(id, dto.status); }
}
