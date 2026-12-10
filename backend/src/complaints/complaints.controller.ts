import { BadRequestException, ConflictException, HttpException, HttpStatus, Body, Controller, Get, NotFoundException, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Min } from 'class-validator';
import type { Request } from 'express';
import { DataSource } from 'typeorm';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { ReservationsService } from '../reservations/reservations.service.js';
import { NotificationEntity } from '../notifications/notification.entity.js';
import { checkSharedGuestAttempts } from '../shared/guest-rate-limit.js';
import { OrdersService } from '../orders/orders.service.js';
import { GuestTrackDto } from '../orders/dto/guest-track.dto.js';
import { GuestReferenceDto } from '../reservations/dto/guest-email.dto.js';

class ComplaintText {
  @IsOptional() @IsIn(['SERVICE','PRODUCT','BOOKING','ORDER','PAYMENT','WAIT','CLEANLINESS','OTHER']) reason?:string;
  @IsOptional() @IsString() @Length(3,120) @Matches(/\S/) subject?: string;
  @IsString() @Length(5,2000) @Matches(/\S/) description: string;
}
class ClientComplaint extends ComplaintText {
  @IsOptional() @IsInt() @Min(1) orderId?: number;
  @IsOptional() @IsInt() @Min(1) reservationId?: number;
}
class GuestComplaint extends GuestReferenceDto {
  @IsOptional() @IsIn(['SERVICE','PRODUCT','BOOKING','ORDER','PAYMENT','WAIT','CLEANLINESS','OTHER']) reason?:string;
  @IsOptional() @IsString() @Length(3,120) @Matches(/\S/) subject?: string;
  @IsString() @Length(5,2000) @Matches(/\S/) description: string;
}
class GuestOrderComplaint extends GuestTrackDto {
  @IsOptional() @IsIn(['SERVICE','PRODUCT','BOOKING','ORDER','PAYMENT','WAIT','CLEANLINESS','OTHER']) reason?:string;
  @IsOptional() @IsString() @Length(3,120) @Matches(/\S/) subject?: string;
  @IsString() @Length(5,2000) @Matches(/\S/) description: string;
}
class CustomerReply { @IsString() @Length(1,2000) @Matches(/\S/) response:string; }
class GuestBookingReply extends GuestReferenceDto { @IsString() @Length(1,2000) @Matches(/\S/) response:string; }
class GuestOrderReply extends GuestTrackDto { @IsString() @Length(1,2000) @Matches(/\S/) response:string; }
class ComplaintReply {
  @IsOptional() @IsIn(['OPEN','IN_PROGRESS','RESOLVED','CLOSED','REJECTED']) status?: string;
  @IsOptional() @IsString() @Length(1,2000) @Matches(/\S/) response?: string;
}
const columns = 'id,reason,subject,description,status,response,responded_at AS respondedAt,created_at AS createdAt,reservation_id AS reservationId,order_id AS orderId';
type ClientRequest = Request & {user:{id:number}};

@Controller('complaints')
export class ComplaintsController {
  constructor(private db: DataSource, private bookings: ReservationsService, private orders: OrdersService) {}

  @Get('mine') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('client')
  mine(@Req() req: ClientRequest) {
    return this.withReplies(this.db.query(`SELECT ${columns} FROM complaints WHERE client_id=? ORDER BY id DESC LIMIT 100`,[req.user.id]));
  }
  @Get() @UseGuards(JwtCookieGuard,RolesGuard) @Roles('gerant')
  list() { return this.withReplies(this.db.query(`SELECT ${columns},client_id AS clientId,COALESCE((SELECT name FROM users WHERE id=complaints.client_id),(SELECT visitor_name FROM reservations WHERE id=complaints.reservation_id),(SELECT guest_name FROM orders WHERE id=complaints.order_id)) AS customerName FROM complaints ORDER BY id DESC LIMIT 100`)); }

  @Post() @UseGuards(JwtCookieGuard,RolesGuard) @Roles('client')
  async create(@Body() dto: ClientComplaint, @Req() req: ClientRequest) {
    await checkSharedGuestAttempts('complaint-client', String(req.user.id), 10);
    return this.insert(dto, req.user.id, dto.reservationId, dto.orderId);
  }
  @Post('guest')
  async guest(@Body() dto: GuestComplaint, @Req() req: Request) {
    await checkSharedGuestAttempts('complaint-guest', req.ip ?? 'unknown', 10);
    const booking = await this.bookings.findByPublicReference(dto.reference, dto.code);
    return this.insert(dto, null, undefined, undefined, booking.reference);
  }
  @Post('guest/history')
  async history(@Body() dto: GuestReferenceDto, @Req() req: Request) {
    await checkSharedGuestAttempts('complaint-guest-history',req.ip ?? 'unknown',30);
    const booking = await this.bookings.findByPublicReference(dto.reference,dto.code);
    return this.withReplies(this.db.query(`SELECT ${columns} FROM complaints WHERE client_id IS NULL AND reservation_id=(SELECT id FROM reservations WHERE reference=? AND client_id IS NULL) ORDER BY id DESC LIMIT 100`,[booking.reference]));
  }
  @Post('guest/order')
  async guestOrder(@Body() dto: GuestOrderComplaint, @Req() req: Request) {
    await checkSharedGuestAttempts('complaint-guest-order', req.ip ?? 'unknown', 10);
    const order = await this.orders.verifyGuestOrder(dto.guestName, dto.trackingToken);
    return this.insert(dto, null, undefined, undefined, undefined, order.id);
  }
  @Post('guest/order/history')
  async guestOrderHistory(@Body() dto: GuestTrackDto, @Req() req: Request) {
    await checkSharedGuestAttempts('complaint-guest-order-history', req.ip ?? 'unknown', 30);
    const order = await this.orders.verifyGuestOrder(dto.guestName, dto.trackingToken);
    return this.withReplies(this.db.query(`SELECT ${columns} FROM complaints WHERE client_id IS NULL AND order_id=? ORDER BY id DESC LIMIT 100`,[order.id]));
  }
  private async withReplies(pending:Promise<Array<{id:number;subject:string;description:string;status:string;response:string|null;createdAt:string;respondedAt:string|null}>>) {
    const rows=await pending;
    if(!rows.length)return [];
    const ids=rows.map(r=>r.id);
    const replies=await this.db.query(`SELECT id,complaint_id AS complaintId,response,author_kind AS authorKind,created_at AS createdAt FROM complaint_replies WHERE complaint_id IN (${ids.map(()=>'?').join(',')}) ORDER BY id ASC`,ids) as Array<{id:number;complaintId:number;response:string;createdAt:string}>;
    const grouped=new Map<number,typeof replies>();
    for(const reply of replies){const list=grouped.get(reply.complaintId)??[];list.push(reply);grouped.set(reply.complaintId,list);}
    return rows.map(row=>({...row,replies:grouped.get(row.id)??[]}));
  }
  private insert(dto: ComplaintText, clientId: number|null, reservationId?: number, orderId?: number, guestReference?: string, guestOrderId?: number) {
    return this.db.transaction(async manager => {
      if(clientId)await manager.query('SELECT id FROM users WHERE id=? FOR UPDATE',[clientId]);
      if (guestOrderId !== undefined) {
        const [order] = await manager.query("SELECT id FROM orders WHERE id=? AND client_id IS NULL FOR UPDATE",[guestOrderId]);
        if (!order) throw new NotFoundException("Commande introuvable");
        orderId = order.id;
      }
      if (guestReference) {
        const [booking] = await manager.query('SELECT id FROM reservations WHERE reference=? AND client_id IS NULL FOR UPDATE',[guestReference]);
        if (!booking) throw new NotFoundException('Réservation introuvable');
        reservationId = booking.id;
      } else if (reservationId && !(await manager.query('SELECT id FROM reservations WHERE id=? AND client_id=?',[reservationId,clientId])).length) {
        throw new NotFoundException('Réservation introuvable');
      }
      if (orderId && guestOrderId === undefined && !(await manager.query('SELECT id FROM orders WHERE id=? AND client_id=?',[orderId,clientId])).length) throw new NotFoundException('Commande introuvable');
      const filter=clientId?'client_id=?':reservationId?'client_id IS NULL AND reservation_id=?':'client_id IS NULL AND order_id=?';
      const owner=clientId??reservationId??orderId;
      if(!owner)throw new NotFoundException('Référence indisponible');
      // Keep the legacy NOT NULL subject column without requiring it from new clients.
      const subject = dto.subject?.trim() || dto.reason || 'OTHER';
      const [existing]=await manager.query(`SELECT id,status FROM complaints WHERE ${filter} AND reservation_id <=> ? AND order_id <=> ? AND subject=? AND description=? AND reason <=> ? AND created_at>=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 10 MINUTE) LIMIT 1`,[owner,reservationId??null,orderId??null,subject,dto.description.trim(),dto.reason??null]);
      if(existing)return {...existing,replayed:true};
      const [count]=await manager.query(`SELECT COUNT(*) n FROM complaints WHERE ${filter} AND created_at>=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 1 HOUR)`,[owner]);
      if(Number(count.n)>=3)throw new HttpException('Limite de réclamations atteinte. Réessayez plus tard.',HttpStatus.TOO_MANY_REQUESTS);
      const result = await manager.query('INSERT INTO complaints (client_id,reservation_id,order_id,subject,description,reason) VALUES (?,?,?,?,?,?)',[clientId,reservationId ?? null,orderId ?? null,subject,dto.description.trim(),dto.reason??null]);
      const id = Number(result.insertId);
      await manager.insert(NotificationEntity,{eventKey:`complaint.created.${id}`,kind:'complaint_created',title:'Nouvelle réclamation',message:`Réclamation n°${id}`,resourceId:id,recipientUserId:null,recipientRole:'gerant'});
      return {id,status:'OPEN'};
    });
  }
  @Post(':id/replies') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('client')
  async clientReply(@Param('id',ParseIntPipe) id:number,@Body() dto:CustomerReply,@Req() req:ClientRequest){await checkSharedGuestAttempts('complaint-reply-client',String(req.user.id),20,3600000);return this.customerReply(id,dto.response,req.user.id);}
  @Post('guest/:id/replies')
  async bookingReply(@Param('id',ParseIntPipe) id:number,@Body() dto:GuestBookingReply,@Req() req:Request){await checkSharedGuestAttempts('complaint-reply-guest',req.ip??'unknown',20,3600000);const booking=await this.bookings.findByPublicReference(dto.reference,dto.code);return this.customerReply(id,dto.response,null,booking.reference);}
  @Post('guest/order/:id/replies')
  async orderReply(@Param('id',ParseIntPipe) id:number,@Body() dto:GuestOrderReply,@Req() req:Request){await checkSharedGuestAttempts('complaint-reply-guest',req.ip??'unknown',20,3600000);const order=await this.orders.verifyGuestOrder(dto.guestName,dto.trackingToken);return this.customerReply(id,dto.response,null,undefined,order.id);}
  private customerReply(id:number,response:string,clientId:number|null,reference?:string,orderId?:number){return this.db.transaction(async m=>{
    const [row]=await m.query('SELECT c.*,r.reference AS booking_reference,r.client_id AS booking_owner FROM complaints c LEFT JOIN reservations r ON r.id=c.reservation_id WHERE c.id=? FOR UPDATE',[id]);
    if(!row||(clientId?row.client_id!==clientId:row.client_id!==null||!(reference?row.booking_reference===reference&&row.booking_owner===null:orderId&&row.order_id===orderId)))throw new NotFoundException('Réclamation introuvable');
    if(!['OPEN','IN_PROGRESS'].includes(row.status))throw new ConflictException('Réclamation clôturée');
    const [duplicate]=await m.query("SELECT id FROM complaint_replies WHERE complaint_id=? AND author_kind='customer' AND response=? AND created_at>=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 10 MINUTE) LIMIT 1",[id,response.trim()]);if(duplicate)return {id,replayed:true};
    const [quota]=await m.query("SELECT COUNT(*) n FROM complaint_replies WHERE complaint_id=? AND author_kind='customer' AND created_at>=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 1 HOUR)",[id]);if(Number(quota.n)>=20)throw new HttpException('Limite de réponses atteinte',429);
    const event=await m.query("INSERT INTO complaint_replies(complaint_id,response,author_kind) VALUES (?,?,'customer')",[id,response.trim()]);
    await m.insert(NotificationEntity,{eventKey:`complaint.customer.reply.${event.insertId}`,kind:'complaint_created',title:'Nouveau message client',message:`Réclamation n°${id}`,resourceId:id,recipientUserId:null,recipientRole:'gerant'});return {id,status:row.status,clientId:row.client_id,reservationId:row.reservation_id,orderId:row.order_id};
  });}
  @Patch(':id') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('gerant')
  reply(@Param('id',ParseIntPipe) id: number, @Body() dto: ComplaintReply) {
    return this.db.transaction(async manager => {
      const [previous] = await manager.query('SELECT client_id,reservation_id,order_id,status,response FROM complaints WHERE id=? FOR UPDATE',[id]);
      if (!previous) throw new NotFoundException('Réclamation introuvable');
      const response = dto.response?.trim();
      const status = dto.status ?? previous.status;
      if (!response && dto.status == null) throw new BadRequestException('Veuillez saisir une réponse.');
      if(dto.status==='REJECTED'&&!response)throw new BadRequestException('Motif du rejet obligatoire');
      if (dto.status === 'RESOLVED' && !response && !previous.response) throw new BadRequestException('Une réponse est requise pour résoudre la réclamation');
      const changed = !!response && response !== previous.response;
      await manager.query('UPDATE complaints SET status=?,response=COALESCE(?,response),responded_at=IF(?,UTC_TIMESTAMP(3),responded_at) WHERE id=?',[status,response ?? null,changed,id]);
      if (changed && previous.client_id) {
        const event = await manager.query('INSERT INTO complaint_replies (complaint_id,response) VALUES (?,?)',[id,response]);
        await manager.insert(NotificationEntity,{eventKey:`complaint.reply.${event.insertId}`,kind:'complaint_replied',title:'Réponse du gérant',message:`Consultez la réponse à votre réclamation n°${id}.`,resourceId:id,recipientUserId:previous.client_id});
      } else if (changed) await manager.query('INSERT INTO complaint_replies (complaint_id,response) VALUES (?,?)',[id,response]);
      return {id,status,clientId:previous.client_id,reservationId:previous.reservation_id,orderId:previous.order_id};
    });
  }
}
