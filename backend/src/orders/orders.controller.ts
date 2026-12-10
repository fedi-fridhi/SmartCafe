import { BadRequestException, Body, HttpException, Res, Optional, Logger, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ForbiddenException, NotFoundException, StreamableFile } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { staffHistory, archiveOrders, staffPayments } from './staff-history.js';
import { tablePerformance } from './table-performance.js';
import { receiptPdf } from './receipt-pdf.js';
import { OptionalJwtCookieGuard } from '../auth/optional-jwt-cookie.guard.js';
import { LiveService } from '../live/live.service.js';
import { SocketService } from '../live/socket.service.js';
import { OrderRateLimit } from './order-rate-limit.js';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto.js';
import { RecordPaymentDto } from './dto/record-payment.dto.js';
import { OrdersService } from './orders.service.js';
import { TableEmailAccessService } from './table-email-access.service.js';
import { GuestEmailDto, VerifyGuestEmailDto } from '../reservations/dto/guest-email.dto.js';
import { IsInt, Min, IsBoolean, IsOptional, IsString, MaxLength, Matches } from 'class-validator';
import { saveGuestSession, loadGuestSession, clearGuestSession, sessionCookieOptions } from '../auth/guest-session.js';
class ApprovalDecisionDto { @IsBoolean() accept: boolean; @IsOptional() @IsString() @MaxLength(200) reason?: string; }
import { GuestTrackDto } from './dto/guest-track.dto.js';
import { checkSharedGuestAttempts } from '../shared/guest-rate-limit.js';

class ExceptionalCodeDto { @IsString() @Matches(/^\d{6}$/) code:string; }
class TableEmailDto extends GuestEmailDto { @IsInt() @Min(1) tableId:number; }
class TableEmailVerifyDto extends VerifyGuestEmailDto { @IsInt() @Min(1) tableId:number; }
class PresenceSecretDto { @Matches(/^[a-f0-9]{64}$/) secret:string; }
class PresenceDto extends PresenceSecretDto { @IsInt() @Min(1) tableId:number; @IsOptional() @IsString() @MaxLength(255) email?:string; @IsString() @MaxLength(100) name:string; }
class TableIdDto { @IsInt() @Min(1) tableId:number; }
class GuestReceiptDto extends GuestTrackDto { @IsInt() @Min(1) paymentId: number; }

@Controller('orders')
export class OrdersController {
  constructor(private readonly service: OrdersService, private readonly db:DataSource, @Optional() private readonly orderRate?:OrderRateLimit,@Optional() private readonly live?:LiveService,@Optional() private readonly sockets?:SocketService, @Optional() private readonly tableAccess?:TableEmailAccessService) {}
  private lastRateAlert=0;
  private rateAlertCount=0;
  private async reportRate(){
    // One aggregated alert at most per ten-minute window, shared deduplication via unique event key.
    const bucket=Math.floor(Date.now()/600000);if(this.lastRateAlert!==bucket){this.lastRateAlert=bucket;this.rateAlertCount=0;}
    if(++this.rateAlertCount!==5)return;
    try{const r=await this.db.query("INSERT IGNORE INTO notifications(event_key,kind,title,message,recipient_role) VALUES (?,?,?,?,?)",[`security.order.rate.${bucket}`,'security_order_rate','Activité de commande inhabituelle','Plusieurs demandes ont été limitées. Vérifiez les commandes et les tables.','gerant']);if(r.affectedRows){Logger.warn('Limitation répétée de commandes','OrderSecurity');this.live?.changed();this.sockets?.notifyRooms(['role:gerant']);}}catch{/* Never turn a rejected request into a successful order. */}
  }
  private async createChecked(dto:CreateOrderDto,req:Request,res:Response|undefined,user:{id:number;role:string}|undefined){
    if(!user||user.role==='client')dto.tableCode=typeof req.cookies?.smartcafe_table_access==='string'?req.cookies.smartcafe_table_access:undefined;
    try{if(this.orderRate)await this.orderRate.check(req.ip??'unknown');else await checkSharedGuestAttempts('order-ip',req.ip??'unknown',60,60000);
      const result=await this.service.create(dto,user?.id??null,user?.role??null);
      if('approval' in result && result.approval){
        if(!result.replayed){this.live?.changed();this.sockets?.notifyRooms(['role:gerant','role:serveur'],'approval.updated');}
        if(!user&&res){res.setHeader('Cache-Control','no-store');await saveGuestSession(this.db,req,res,'approval',{id:result.approval.id});}
      } else if(!user&&res){const scope=await loadGuestSession(this.db,req,'approval');if(scope&&Number.isSafeInteger(scope.id)){const tracked=await this.service.guestApproval(scope.id).catch(()=>null);if(!tracked||!['pending','authorized'].includes(tracked.status))await clearGuestSession(this.db,req,res,'approval');}}
      return result;
    }catch(e){if(e instanceof HttpException&&e.getStatus()===429){res?.setHeader('Retry-After','60');await this.reportRate();}throw e;}
  }
  @Get('approvals') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('gerant')
  approvals(){return this.service.approvalsForManager();}
  @Get('approvals/mine') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('client','serveur','gerant')
  myApprovals(@Req() req:Request & {user:{id:number}}){return this.service.approvalsForUser(req.user.id);}
  @Get('approvals/guest') @UseGuards(OptionalJwtCookieGuard)
  async guestApproval(@Req() req:Request,@Res({passthrough:true}) res:Response){
    res.setHeader('Cache-Control','no-store');if((req as any).user)throw new ForbiddenException('Session visiteur uniquement');
    await checkSharedGuestAttempts('guest-approval',req.ip??'unknown',120);
    const scope=await loadGuestSession(this.db,req,'approval');
    if(!scope||!Number.isSafeInteger(scope.id))return {approval:null};
    const approval=await this.service.guestApproval(scope.id);if(!approval)await clearGuestSession(this.db,req,res,'approval');return {approval};
  }
  @Patch('approvals/:id') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('gerant')
  async decide(@Param('id',ParseIntPipe) id:number,@Body() dto:ApprovalDecisionDto,@Req() req:Request & {user:{id:number}}){return this.service.decideApproval(id,req.user.id,dto.accept,dto.reason);}
  @Get('approvals/staff') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('serveur')
  staffApprovals(){return this.service.approvalsForManager();}
  @Post('approvals/:id/code') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('serveur')
  issueCode(@Param('id',ParseIntPipe) id:number,@Req() req:Request & {user:{id:number}},@Res({passthrough:true}) res:Response){res.setHeader('Cache-Control','no-store');return this.service.issueApprovalCode(id,req.user.id);}
  @Post('approvals/:id/confirm') @UseGuards(OptionalJwtCookieGuard)
  async confirmCode(@Param('id',ParseIntPipe) id:number,@Body() dto:ExceptionalCodeDto,@Req() req:Request){await checkSharedGuestAttempts('approval-confirm',req.ip??'unknown',30,60000);const user=(req as any).user;const scope=user?null:await loadGuestSession(this.db,req,'approval');return this.service.confirmApproval(id,user?.id??null,scope?.id??null,dto.code);}
  @Post('approvals/:id/cancel') @UseGuards(OptionalJwtCookieGuard)
  async cancelApproval(@Param('id',ParseIntPipe) id:number,@Req() req:Request){const user=(req as any).user;const scope=user?null:await loadGuestSession(this.db,req,'approval');return this.service.cancelApproval(id,user?.id??null,scope?.id??null);}
  @Post('table-access/presence') @UseGuards(OptionalJwtCookieGuard)
  async requestPresence(@Body() dto:PresenceDto,@Req() req:Request){const user=(req as any).user;if(user&&user.role!=='client')throw new ForbiddenException('Utilisez votre compte client.');if(!user&&(!dto.email||!/^\S+@\S+\.\S+$/.test(dto.email.trim())))throw new BadRequestException('Adresse e-mail invalide.');await checkSharedGuestAttempts('table-presence',req.ip??'unknown',20);const r=await this.tableAccess!.requestPresence(dto.tableId,dto.email??'',user?.name??dto.name,dto.secret,user);if(!r.replayed){this.live?.changed();this.sockets?.notifyRooms(['role:serveur','role:gerant'],'table.status.updated');}return r;}
  @Post('table-access/presence/status') @UseGuards(OptionalJwtCookieGuard)
  async presenceStatus(@Body() dto:PresenceSecretDto,@Req() req:Request){await checkSharedGuestAttempts('table-presence-status',req.ip??'unknown',180,60000);return this.tableAccess!.presenceStatus(dto.secret,(req as any).user);}
  @Get('table-access/presence/pending') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('serveur','gerant')
  pendingPresence(){return this.tableAccess!.pendingPresence();}
  @Patch('table-access/presence/:id') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('serveur','gerant')
  async decidePresence(@Param('id',ParseIntPipe) id:number,@Body() dto:ApprovalDecisionDto,@Req() req:Request & {user:{id:number}}){const r=await this.tableAccess!.decidePresence(id,dto.accept,req.user.id);if(!r.replayed){this.live?.changed();this.sockets?.notifyAvailability?.();this.sockets?.notifyRooms(['role:serveur','role:gerant'],'table.status.updated');}return r;}
  @Post('table-access/email/request') @UseGuards(OptionalJwtCookieGuard)
  async requestTableEmail(@Body() dto:TableEmailDto,@Req() req:Request){if((req as any).user)throw new ForbiddenException('Utilisez votre compte client.');await checkSharedGuestAttempts('table-email-request',req.ip??'unknown',20);return this.tableAccess!.request(dto.tableId,dto.email);}
  private tableCookie(res:Response,result:{tableId:number;token:string}){res.setHeader('Cache-Control','no-store');res.cookie('smartcafe_table_access',result.token,{...sessionCookieOptions(),maxAge:12*3600000});return {tableId:result.tableId};}
  @Post('table-access/email/verify') @UseGuards(OptionalJwtCookieGuard)
  async verifyTableEmail(@Body() dto:TableEmailVerifyDto,@Req() req:Request,@Res({passthrough:true}) res:Response){if((req as any).user)throw new ForbiddenException('Utilisez votre compte client.');await checkSharedGuestAttempts('table-email-verify',req.ip??'unknown',40);return this.tableCookie(res,await this.tableAccess!.verify(dto.tableId,dto.email,dto.code));}
  @Post('table-access/client') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('client')
  async activateClientTable(@Body() dto:TableIdDto,@Req() req:Request,@Res({passthrough:true}) res:Response){return this.tableCookie(res,await this.tableAccess!.activateClient(dto.tableId,(req as any).user));}
  @Get('table-access') @UseGuards(OptionalJwtCookieGuard)
  async currentTable(@Req() req:Request,@Res({passthrough:true}) res:Response){res.setHeader('Cache-Control','no-store');return this.tableAccess!.current(req.cookies?.smartcafe_table_access,(req as any).user);}
  @Get('staff-history') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('serveur','barista')
  staffHistory(@Req() req:Request & {user:{id:number;role:'serveur'|'barista'}}){return staffHistory(this.db,req.user.id,req.user.role);}
  @Post('staff-history/archive-all') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('serveur','barista')
  archiveAll(@Req() req:Request & {user:{id:number;role:'serveur'|'barista'}}){return archiveOrders(this.db,req.user.id,req.user.role);}
  @Post('staff-history/:id/archive') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('serveur','barista')
  archiveOne(@Param('id',ParseIntPipe) id:number,@Req() req:Request & {user:{id:number;role:'serveur'|'barista'}}){return archiveOrders(this.db,req.user.id,req.user.role,id);}
  @Post('staff-history/:id/restore') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('serveur','barista')
  restoreOne(@Param('id',ParseIntPipe) id:number,@Req() req:Request & {user:{id:number;role:'serveur'|'barista'}}){return archiveOrders(this.db,req.user.id,req.user.role,id,true);}
  @Get('staff-payments') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('serveur','gerant')
  staffPayments(@Req() req:Request & {user:{id:number;role:'serveur'|'gerant'}},@Query('from') from:string,@Query('to') to:string,@Query('employee') employee?:string,@Query('method') method?:string){if(employee!==undefined&&(!/^\d+$/.test(employee)||!Number.isSafeInteger(Number(employee))||Number(employee)<1))throw new BadRequestException('Employé invalide');return staffPayments(this.db,req.user.id,req.user.role,from,to,employee?Number(employee):undefined,method);}
  @Get('kitchen') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('barista','gerant')
  kitchen() { return this.service.kitchen(); }
  @Get('table-performance') @UseGuards(JwtCookieGuard,RolesGuard) @Roles('gerant')
  performance(@Query('from') from:string,@Query('to') to:string) { return tablePerformance(this.db,from,to); }
  @Post('guest') @UseGuards(OptionalJwtCookieGuard)
  createGuest(@Body() dto: CreateOrderDto, @Req() req:Request,@Res({passthrough:true}) res?:Response) { if((req as any).user)throw new ForbiddenException('Utilisez votre espace de commande.'); return this.createChecked(dto,req,res,undefined); }
  @Post('guest/track')
  async trackGuest(@Body() dto: GuestTrackDto, @Req() req: Request) {
    await checkSharedGuestAttempts('order', req.ip ?? req.socket.remoteAddress ?? 'unknown');
    return this.service.trackGuestOrder(dto.guestName, dto.trackingToken);
  }
  @Post('guest/receipts')
  async guestReceipts(@Body() dto:GuestTrackDto,@Req() req:Request) {
    await checkSharedGuestAttempts('guest-receipts',req.ip ?? 'unknown',30);
    const verified=await this.service.verifyGuestOrder(dto.guestName,dto.trackingToken);
    const receipt=await this.service.getReceipt(verified.id,0,'guest');
    return receipt.payments.filter(p=>p.kind==='payment').map(({id,amount,tip,createdAt,recordedByName,method})=>({id,amount,tip,createdAt,recordedByName,method}));
  }
  @Post('guest/receipt/pdf')
  async guestReceiptPdf(@Body() dto:GuestReceiptDto,@Req() req:Request) {
    await checkSharedGuestAttempts('guest-receipt-pdf',req.ip ?? 'unknown',20);
    const verified=await this.service.verifyGuestOrder(dto.guestName,dto.trackingToken);
    const receipt=await this.service.getReceipt(verified.id,0,'guest');
    const payment=receipt.payments.find(p=>p.id===dto.paymentId&&p.kind==='payment');
    if(!payment)throw new NotFoundException('Reçu introuvable');
    return new StreamableFile(receiptPdf(receipt,payment),{type:'application/pdf',disposition:'attachment; filename="SC-R-'+payment.id+'.pdf"'});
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
  @Get() findAll(@Req() req:Request & {user:{id:number;role:string}}) { return this.service.findAll(req.user.role==='serveur'?req.user.id:undefined); }
  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('client', 'serveur', 'gerant')
  @Post() create(@Body() dto: CreateOrderDto, @Req() req: Request,@Res({passthrough:true}) res?:Response) {
    const user = (req as Request & { user?: { id: number; role: string } }).user;
    return this.createChecked(dto,req,res,user);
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
  @Patch(':id/status') updateStatus(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateOrderStatusDto, @Req() req:Request & {user:{role:string}}) { if (req.user.role==='barista' && !['acceptee','en_preparation','prete'].includes(dto.status)) throw new ForbiddenException('Action réservée au service en salle'); if (req.user.role==='serveur' && !['servie','annulee'].includes(dto.status)) throw new ForbiddenException('Action réservée à la préparation'); return this.service.updateStatus(id, dto.status).then(order => req.user.role==='barista' ? {id:order.id,status:order.status,clientId:order.clientId} : order); }
  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant', 'serveur')
  @Post(':id/payments') recordPayment(@Param('id', ParseIntPipe) id: number, @Body() dto: RecordPaymentDto, @Req() req: Request) {
    if(dto.method==='especes'&&dto.cashReceived===undefined)throw new BadRequestException('Saisissez les espèces réellement remises.');
    return this.service.recordPayment(id, (req as Request & { user: { id: number } }).user.id, dto.method, dto.amount, dto.requestKey, dto.tip, undefined, undefined, dto.cashReceived);
  }
  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant')
  @Post(':id/refund') refund(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    return this.service.recordFullRefund(id, (req as Request & { user: { id: number } }).user.id);
  }
}
