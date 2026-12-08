import { BadRequestException, Body, Controller, Get, NotFoundException, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Min } from 'class-validator';
import type { Request } from 'express';
import { DataSource } from 'typeorm';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { ReservationsService } from '../reservations/reservations.service.js';
import { NotificationEntity } from '../notifications/notification.entity.js';
import { checkGuestAttempts } from '../shared/guest-rate-limit.js';
import { GuestReferenceDto } from '../reservations/dto/guest-email.dto.js';

class ComplaintText {
  @IsString() @Length(3,120) @Matches(/\S/) subject: string;
  @IsString() @Length(5,4000) @Matches(/\S/) description: string;
}
class ClientComplaint extends ComplaintText {
  @IsOptional() @IsInt() @Min(1) orderId?: number;
  @IsOptional() @IsInt() @Min(1) reservationId?: number;
}
class GuestComplaint extends GuestReferenceDto {
  @IsString() @Length(3,120) @Matches(/\S/) subject: string;
  @IsString() @Length(5,4000) @Matches(/\S/) description: string;
}
class ComplaintReply {
  @IsIn(['OPEN','IN_PROGRESS','RESOLVED','CLOSED']) status: string;
  @IsOptional() @IsString() @Length(1,4000) @Matches(/\S/) response?: string;
}
const columns = 'id,subject,description,status,response,responded_at AS respondedAt,created_at AS createdAt,reservation_id AS reservationId,order_id AS orderId';
type ClientRequest = Request & {user:{id:number}};

@Controller('complaints')
export class ComplaintsController {
  constructor(private db: DataSource, private bookings: ReservationsService) {}

  @Get('mine') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('client')
  mine(@Req() req: ClientRequest) {
    return this.db.query(`SELECT ${columns} FROM complaints WHERE client_id=? ORDER BY id DESC LIMIT 100`,[req.user.id]);
  }
  @Get() @UseGuards(JwtCookieGuard,RolesGuard) @Roles('gerant')
  list() { return this.db.query(`SELECT ${columns} FROM complaints ORDER BY id DESC LIMIT 100`); }

  @Post() @UseGuards(JwtCookieGuard,RolesGuard) @Roles('client')
  create(@Body() dto: ClientComplaint, @Req() req: ClientRequest) {
    checkGuestAttempts('complaint-client', String(req.user.id), 10);
    return this.insert(dto, req.user.id, dto.reservationId, dto.orderId);
  }
  @Post('guest')
  async guest(@Body() dto: GuestComplaint, @Req() req: Request) {
    checkGuestAttempts('complaint-guest', req.ip ?? 'unknown', 10);
    const booking = await this.bookings.findByPublicReference(dto.reference, dto.code);
    return this.insert(dto, null, undefined, undefined, booking.reference);
  }
  @Post('guest/history')
  async history(@Body() dto: GuestReferenceDto, @Req() req: Request) {
    checkGuestAttempts('complaint-guest-history',req.ip ?? 'unknown',30);
    const booking = await this.bookings.findByPublicReference(dto.reference,dto.code);
    return this.db.query(`SELECT ${columns} FROM complaints WHERE client_id IS NULL AND reservation_id=(SELECT id FROM reservations WHERE reference=? AND client_id IS NULL) ORDER BY id DESC LIMIT 100`,[booking.reference]);
  }
  private insert(dto: ComplaintText, clientId: number|null, reservationId?: number, orderId?: number, guestReference?: string) {
    return this.db.transaction(async manager => {
      if (guestReference) {
        const [booking] = await manager.query('SELECT id FROM reservations WHERE reference=? AND client_id IS NULL FOR UPDATE',[guestReference]);
        if (!booking) throw new NotFoundException('Réservation introuvable');
        reservationId = booking.id;
      } else if (reservationId && !(await manager.query('SELECT id FROM reservations WHERE id=? AND client_id=?',[reservationId,clientId])).length) {
        throw new NotFoundException('Réservation introuvable');
      }
      if (orderId && !(await manager.query('SELECT id FROM orders WHERE id=? AND client_id=?',[orderId,clientId])).length) throw new NotFoundException('Commande introuvable');
      const result = await manager.query('INSERT INTO complaints (client_id,reservation_id,order_id,subject,description) VALUES (?,?,?,?,?)',[clientId,reservationId ?? null,orderId ?? null,dto.subject.trim(),dto.description.trim()]);
      const id = Number(result.insertId);
      await manager.insert(NotificationEntity,{eventKey:`complaint.created.${id}`,kind:'complaint_created',title:'Nouvelle réclamation',message:`Réclamation n°${id}`,resourceId:id,recipientUserId:null});
      return {id,status:'OPEN'};
    });
  }
  @Patch(':id') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('gerant')
  reply(@Param('id',ParseIntPipe) id: number, @Body() dto: ComplaintReply) {
    return this.db.transaction(async manager => {
      const [previous] = await manager.query('SELECT client_id,status,response FROM complaints WHERE id=? FOR UPDATE',[id]);
      if (!previous) throw new NotFoundException('Réclamation introuvable');
      const response = dto.response?.trim();
      if (dto.status === 'RESOLVED' && !response && !previous.response) throw new BadRequestException('Une réponse est requise pour résoudre la réclamation');
      const changed = !!response && response !== previous.response;
      await manager.query('UPDATE complaints SET status=?,response=COALESCE(?,response),responded_at=IF(?,UTC_TIMESTAMP(3),responded_at) WHERE id=?',[dto.status,response ?? null,changed,id]);
      if (changed && previous.client_id) {
        const event = await manager.query('INSERT INTO complaint_replies (complaint_id,response) VALUES (?,?)',[id,response]);
        await manager.insert(NotificationEntity,{eventKey:`complaint.reply.${event.insertId}`,kind:'complaint_replied',title:'Réponse du gérant',message:`Consultez la réponse à votre réclamation n°${id}.`,resourceId:id,recipientUserId:previous.client_id});
      } else if (changed) await manager.query('INSERT INTO complaint_replies (complaint_id,response) VALUES (?,?)',[id,response]);
      return {id,status:dto.status,clientId:previous.client_id};
    });
  }
}
