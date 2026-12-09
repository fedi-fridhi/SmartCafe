import { BadRequestException, Body, Controller, ForbiddenException, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { createHash } from 'node:crypto';
import { IsArray, ArrayMaxSize, IsIn, IsString, MaxLength, IsOptional, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { DataSource } from 'typeorm';
import { ReservationsService } from '../reservations/reservations.service.js';
import { OrdersService } from '../orders/orders.service.js';
import { GuestReferenceDto } from '../reservations/dto/guest-email.dto.js';
import { GuestTrackDto } from '../orders/dto/guest-track.dto.js';
import { OptionalJwtCookieGuard } from './optional-jwt-cookie.guard.js';
import { checkSharedGuestAttempts } from '../shared/guest-rate-limit.js';
import { clearGuestSession, loadGuestSession, saveGuestSession } from './guest-session.js';
class GuestNoteStateDto {
 @IsIn(['list','read','delete']) action:'list'|'read'|'delete';
 @IsArray() @ArrayMaxSize(100) @IsString({each:true}) @MaxLength(250,{each:true}) ids:string[];
 @IsOptional() @ValidateNested() @Type(()=>GuestReferenceDto) booking?:GuestReferenceDto;
 @IsOptional() @ValidateNested() @Type(()=>GuestTrackDto) order?:GuestTrackDto;
}
const noteDigest=(value:string)=>createHash('sha256').update(value).digest('hex');
@Controller('guest-session')
@UseGuards(OptionalJwtCookieGuard)
export class GuestSessionController {
 constructor(private db:DataSource,private bookings:ReservationsService,private orders:OrdersService){}
 private async check(req:Request,res:Response){res.setHeader('Cache-Control','no-store');if((req as any).user)throw new ForbiddenException('Session visiteur uniquement');await checkSharedGuestAttempts('guest-session',req.ip??'unknown',60);}
 @Post('booking') async booking(@Body() dto:GuestReferenceDto,@Req() req:Request,@Res({passthrough:true}) res:Response){await this.check(req,res);await this.bookings.findByPublicReference(dto.reference,dto.code);await saveGuestSession(this.db,req,res,'booking',dto);return {ok:true};}
 @Post('order') async order(@Body() dto:GuestTrackDto,@Req() req:Request,@Res({passthrough:true}) res:Response){await this.check(req,res);await this.orders.verifyGuestOrder(dto.guestName,dto.trackingToken);await saveGuestSession(this.db,req,res,'order',dto);return {ok:true};}
 @Get() async current(@Req() req:Request,@Res({passthrough:true}) res:Response){await this.check(req,res);const booking=await loadGuestSession(this.db,req,'booking'),order=await loadGuestSession(this.db,req,'order');
  let activeBooking=null,activeOrder=null;
  if(booking){try{const r=await this.bookings.findByPublicReference(booking.reference,booking.code);if(['en_attente','confirmee'].includes(r.status))activeBooking=booking;}catch{/* revoked or invalid */}if(!activeBooking)await clearGuestSession(this.db,req,res,'booking');}
  if(order){try{const r=await this.orders.trackGuestOrder(order.guestName,order.trackingToken);if(r.status!=='annulee'&&(!['paye','rembourse'].includes(r.paymentStatus)||r.activeOccupation))activeOrder=order;}catch{/* revoked or invalid */}if(!activeOrder)await clearGuestSession(this.db,req,res,'order');}
  return {booking:activeBooking,order:activeOrder};
 }
 @Post('notification-state') async notificationState(@Body() dto:GuestNoteStateDto,@Req() req:Request,@Res({passthrough:true}) res:Response){
  await this.check(req,res);
  const prefixes:string[]=[];
  if(dto.booking){const b=await this.bookings.findByPublicReference(dto.booking.reference,dto.booking.code);prefixes.push(`booking:${b.reference}:`);}
  if(dto.order){const o=await this.orders.verifyGuestOrder(dto.order.guestName,dto.order.trackingToken);prefixes.push(`order:${o.reference}:`);}
  const approval=await loadGuestSession(this.db,req,'approval');if(approval&&Number.isSafeInteger(approval.id))prefixes.push(`approval:${approval.id}:`);
  const requested=[...new Set(dto.ids)].map(id=>({id,prefix:prefixes.find(p=>id.startsWith(p))}));
  if(dto.action!=='list'&&requested.some(p=>!p.prefix))throw new ForbiddenException('Notification inaccessible');
  const pairs=requested.filter(p=>p.prefix);
  if(!pairs.length)return [];
  return this.db.transaction(async m=>{
   const result:Array<{id:string;readAt:string|null;deletedAt:string|null}>=[];
   for(const p of pairs){const scope=noteDigest(p.prefix!),hash=noteDigest(p.id);
    if(dto.action!=='list'){
     // At most 500 persisted notification states per verified resource; bounded storage.
     const [existing]=await m.query('SELECT 1 n FROM guest_notification_state WHERE scope_hash=? AND note_hash=?',[scope,hash]);
     if(!existing){const [count]=await m.query('SELECT COUNT(*) n FROM guest_notification_state WHERE scope_hash=?',[scope]);if(Number(count.n)>=500)throw new BadRequestException('Historique de notifications saturé.');}
     const field=dto.action==='read'?'read_at':'deleted_at';
     await m.query(`INSERT INTO guest_notification_state(scope_hash,note_hash,${field}) VALUES(?,?,UTC_TIMESTAMP(3)) ON DUPLICATE KEY UPDATE ${field}=COALESCE(${field},VALUES(${field}))`,[scope,hash]);
    }
    const [row]=await m.query('SELECT read_at readAt,deleted_at deletedAt FROM guest_notification_state WHERE scope_hash=? AND note_hash=?',[scope,hash]);
    result.push({id:p.id,readAt:row?.readAt??null,deletedAt:row?.deletedAt??null});
   }
   return result;
  });
 }
 @Post('clear/booking') async clearBooking(@Req() req:Request,@Res({passthrough:true}) res:Response){await clearGuestSession(this.db,req,res,'booking');return {ok:true};}
 @Post('clear/order') async clearOrder(@Req() req:Request,@Res({passthrough:true}) res:Response){await clearGuestSession(this.db,req,res,'order');return {ok:true};}
 @Post('clear') async clear(@Req() req:Request,@Res({passthrough:true}) res:Response){res.setHeader('Cache-Control','no-store');await clearGuestSession(this.db,req,res);return {ok:true};}
}
