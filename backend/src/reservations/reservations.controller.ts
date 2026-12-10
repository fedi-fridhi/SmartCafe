import { ForbiddenException, Body, Controller, Get, Patch, Param, ParseIntPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { OptionalJwtCookieGuard } from '../auth/optional-jwt-cookie.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { CreateReservationDto } from './dto/create-reservation.dto.js';
import { UpdateReservationDto } from './dto/update-reservation.dto.js';
import { ReservationsService } from './reservations.service.js';
import { VerifyGuestReservationDto } from './dto/verify-guest-reservation.dto.js';
import { GuestVerificationService } from './guest-verification.service.js';
import { GuestEmailDto, VerifyGuestEmailDto, GuestReferenceDto } from './dto/guest-email.dto.js';
import { checkSharedGuestAttempts } from '../shared/guest-rate-limit.js';

@Controller('reservations')
export class ReservationsController {
  constructor(private readonly service: ReservationsService, private readonly guestVerification: GuestVerificationService) {}

  @Get('config') config() { return {emailVerificationRequired:this.guestVerification.required}; }

  @Post('guest/email/request')
  async requestEmail(@Body() dto:GuestEmailDto,@Req() req:Request) {
    await checkSharedGuestAttempts('guest-email-request-ip',req.ip ?? 'unknown',30);
    await checkSharedGuestAttempts('guest-email-request',dto.email.trim().toLowerCase(),10);
    return this.guestVerification.request(dto.email);
  }
  @Post('guest/email/verify')
  async verifyEmail(@Body() dto:VerifyGuestEmailDto,@Req() req:Request) {
    await checkSharedGuestAttempts('guest-email-verify-ip',req.ip ?? 'unknown',40);
    return this.guestVerification.verify(dto.email,dto.code);
  }
  @Post('guest/reference')
  async guestReference(@Body() dto:GuestReferenceDto,@Req() req:Request) {
    await checkSharedGuestAttempts('guest-reference',req.ip ?? 'unknown');
    return this.service.findByPublicReference(dto.reference,dto.code);
  }
  @Post('guest/cancel')
  async guestCancel(@Body() dto:GuestReferenceDto,@Req() req:Request) {
    await checkSharedGuestAttempts('guest-cancel',req.ip ?? 'unknown');
    return this.service.findByPublicReference(dto.reference,dto.code,true);
  }

  @Get('availability')
  availability(@Query('startsAt') startsAt: string, @Query('partySize') partySize: string) {
    return this.service.findAvailability(startsAt, partySize);
  }

  @Post('guest/verify')
  async verifyGuest(@Body() dto: VerifyGuestReservationDto, @Req() req: Request) {
    await checkSharedGuestAttempts('reservation', req.ip ?? req.socket.remoteAddress ?? 'unknown');
    return this.service.verifyGuest(dto.visitorName, dto.code);
  }

  @UseGuards(OptionalJwtCookieGuard)
  @Post()
  async create(@Body() dto: CreateReservationDto, @Req() req: Request) {
    const user = (req as Request & { user?: { id: number; role: string; email: string } }).user;
    if (user?.role === 'client') return this.service.create({...dto,email:user.email},user.id);
    if(user) throw new ForbiddenException('Cette action est réservée aux clients.');
    await checkSharedGuestAttempts('guest-booking-ip',req.ip ?? 'unknown',30);
    await checkSharedGuestAttempts('guest-booking-email',dto.email.trim().toLowerCase(),5);
    return this.service.create(dto,null);
  }

  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant', 'serveur')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant')
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateReservationDto) {
    return this.service.update(id, dto);
  }

  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant')
  @Patch(':id/cancel')
  cancel(@Param('id', ParseIntPipe) id: number) {
    return this.service.changeLifecycle(id, 'cancel');
  }

  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant')
  @Patch(':id/complete')
  complete(@Param('id', ParseIntPipe) id: number) {
    return this.service.changeLifecycle(id, 'complete');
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
