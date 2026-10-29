import { Body, Controller, Get, Patch, Param, ParseIntPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { OptionalJwtCookieGuard } from '../auth/optional-jwt-cookie.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { CreateReservationDto } from './dto/create-reservation.dto.js';
import { ReservationsService } from './reservations.service.js';

@Controller('reservations')
export class ReservationsController {
  constructor(private readonly service: ReservationsService) {}

  @Get('availability')
  availability(@Query('startsAt') startsAt: string, @Query('partySize') partySize: string) {
    return this.service.findAvailability(startsAt, partySize);
  }

  @UseGuards(OptionalJwtCookieGuard)
  @Post()
  create(@Body() dto: CreateReservationDto, @Req() req: Request) {
    const user = (req as Request & { user?: { id: number } }).user;
    return this.service.create(dto, user?.id ?? null);
  }

  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant', 'serveur')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant')
  @Patch(':id/confirm')
  confirm(@Param('id', ParseIntPipe) id: number) {
    return this.service.setStatus(id, 'confirmee');
  }

  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant')
  @Patch(':id/refuse')
  refuse(@Param('id', ParseIntPipe) id: number) {
    return this.service.setStatus(id, 'refusee');
  }
}
