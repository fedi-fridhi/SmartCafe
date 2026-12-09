import { BadRequestException, Body, ConflictException, ForbiddenException, Controller, Get, NotFoundException, Param, ParseIntPipe, Post, Req, UseGuards, Optional } from '@nestjs/common';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import { randomUUID } from 'node:crypto';
import { DataSource, IsNull } from 'typeorm';
import type { Request } from 'express';
import { OptionalJwtCookieGuard } from '../auth/optional-jwt-cookie.guard.js';
import { GuestTrackDto } from './dto/guest-track.dto.js';
import { checkSharedGuestAttempts } from '../shared/guest-rate-limit.js';
import { paymentTipCents } from './payment-money.js';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { SocketService } from '../live/socket.service.js';
import { NotificationEntity } from '../notifications/notification.entity.js';
import { OrderEntity } from './order.entity.js';
import { OrdersService } from './orders.service.js';
import { TpePaymentEntity, type TpePaymentMethod } from './tpe-payment.entity.js';

class PaymentChoiceDto {
  @IsIn(['CASH', 'CARD_TPE'])
  method: TpePaymentMethod;

  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(999999)
  tip?: number;
}

class RequestTpePaymentDto extends PaymentChoiceDto {
  @IsInt() @Min(1) orderId: number;
}
class GuestPaymentDto extends GuestTrackDto {
  @IsIn(['CASH','CARD_TPE']) method: TpePaymentMethod;
  @IsOptional() @IsNumber({maxDecimalPlaces:2}) @Min(0) @Max(999999) tip?:number;
}

class ConfirmTpePaymentDto {
  @IsOptional() @IsNumber({maxDecimalPlaces:2}) @Min(0) @Max(999999.99) cashReceived?:number;
  @IsOptional() @IsString() @Length(1, 80)
  tpeReference?: string;
}

class FailTpePaymentDto {
  @IsOptional() @IsIn(['FAILED', 'CANCELLED'])
  status?: 'FAILED' | 'CANCELLED';
}

type AuthRequest = Request & { user: { id: number; role: string } };

@Controller('payments')
export class TpePaymentsController {
  constructor(
    private readonly db: DataSource,
    private readonly orders: OrdersService,
    @Optional() private readonly sockets?: SocketService,
  ) {}

  @Post('request')
  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('client', 'serveur', 'gerant')
  requestPayment(@Body() dto: RequestTpePaymentDto, @Req() req: AuthRequest) {
    return this.createRequest(dto.orderId, dto, req.user);
  }

  @Post('guest/request')
  @UseGuards(OptionalJwtCookieGuard)
  async requestGuest(@Body() dto: GuestPaymentDto, @Req() req: Request & {user?: AuthRequest['user']}) {
    if (req.user) throw new ForbiddenException('Utilisez votre espace connecté');
    await checkSharedGuestAttempts('guest-payment',req.ip ?? req.socket.remoteAddress ?? 'unknown', 20);
    const order = await this.orders.verifyGuestOrder(dto.guestName, dto.trackingToken);
    const request = await this.createRequest(order.id, dto, null);
    if(!request.replayed)this.sockets?.notifyRooms([`guest:order:${order.id}`],'payment.requested');
    return {reference:request.reference,method:request.method,status:request.status,totalAmount:request.totalAmount,replayed:request.replayed};
  }

  private createRequest(orderId:number, dto: PaymentChoiceDto, user: AuthRequest['user'] | null) {
    const tip = paymentTipCents(dto.tip ?? 0) / 100;
    return this.db.transaction(async (manager) => {
      const order = await manager.findOne(OrderEntity, {
        where: user === null ? {id:orderId,clientId:IsNull()} : user.role === 'client' ? {id:orderId,clientId:user.id} : {id:orderId},
        lock: { mode: 'pessimistic_write' },
      });
      if (!order) throw new NotFoundException('Commande introuvable');
      if (order.status !== 'servie' || !['non_paye', 'partiel'].includes(order.paymentStatus)) {
        throw new ConflictException('La commande doit être servie et présenter un solde à régler');
      }

      const [{ paid }] = await manager.query(
        "SELECT COALESCE(SUM(amount), 0) AS paid FROM payment_records WHERE order_id = ? AND kind = 'payment'",
        [order.id],
      );
      const remainingCents = Math.round(Number(order.total) * 100) - Math.round(Number(paid) * 100);
      if (remainingCents <= 0) throw new ConflictException('Commande déjà réglée');

      const initialAmount = remainingCents / 100;
      const totalAmount = (remainingCents + paymentTipCents(tip, remainingCents)) / 100;
      const existingPending = await manager.findOne(TpePaymentEntity, {
        where: { orderId: order.id, status: 'PENDING' },
        lock: { mode: 'pessimistic_write' },
      });
      if (existingPending) {
        if (existingPending.method === dto.method && Number(existingPending.tipAmount) === tip && Number(existingPending.initialAmount) === initialAmount) {
          return { ...existingPending, clientId: order.clientId, replayed: true };
        }
        existingPending.status = 'CANCELLED';
        existingPending.confirmedAt = new Date();
        await manager.save(TpePaymentEntity, existingPending);
      }

      const reference = 'PAY-' + randomUUID().replaceAll('-', '').toUpperCase();

      const entity = manager.create(TpePaymentEntity, {
        reference,
        orderId: order.id,
        tableId: order.tableId,
        requestedByUserId: user?.id ?? null,
        confirmedByUserId: null,
        method: dto.method,
        initialAmount,
        discountAmount: 0,
        tipAmount: tip,
        totalAmount,
        tpeReference: null,
        status: 'PENDING',
        confirmedAt: null,
      });
      const saved = await manager.save(TpePaymentEntity, entity);
      await manager.insert(NotificationEntity,{eventKey:`server.payment.request.${saved.id}`,kind:"payment_requested",title:"Demande de paiement",message:`Commande ${order.reference} : ${dto.method}.`,resourceId:order.id,recipientRole:"serveur",recipientUserId:null,readAt:null});
      return { ...saved, clientId: order.clientId, replayed: false };
    });
  }

  @Get('pending')
  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('serveur', 'gerant')
  listPending() {
    return this.db.query(
      `SELECT p.id, p.reference, p.order_id AS orderId, o.reference AS orderReference,
              p.table_id AS tableId, t.table_number AS tableNumber,
              p.method, p.initial_amount AS initialAmount, p.discount_amount AS discountAmount,
              p.tip_amount AS tipAmount, p.total_amount AS totalAmount, p.status, p.created_at AS createdAt
       FROM tpe_payment_requests p
       JOIN orders o ON o.id = p.order_id
       JOIN cafe_tables t ON t.id = p.table_id
       WHERE p.status = 'PENDING'
       ORDER BY p.created_at ASC`,
    );
  }

  @Get('order/:orderId')
  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('client', 'serveur', 'gerant')
  async listForOrder(@Param('orderId', ParseIntPipe) orderId: number, @Req() req: AuthRequest) {
    const order = await this.db.getRepository(OrderEntity).findOneBy({ id: orderId });
    if (!order || (req.user.role === 'client' && order.clientId !== req.user.id)) {
      throw new NotFoundException('Commande introuvable');
    }
    return this.db.getRepository(TpePaymentEntity).find({
      where: { orderId },
      order: { createdAt: 'DESC' },
      take: 10,
    });
  }

  @Post(':id/confirm')
  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('serveur', 'gerant')
  async confirmPayment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ConfirmTpePaymentDto,
    @Req() req: AuthRequest,
  ) {
    // The immutable order ID lets every settlement path acquire locks in the same order.
    const request = await this.db.getRepository(TpePaymentEntity).findOne({select:{orderId:true},where:{id}});
    if (!request) throw new NotFoundException('Demande de paiement introuvable');
    return this.db.transaction(async (manager) => {
      const order = await manager.findOneOrFail(OrderEntity, {where:{id:request.orderId},lock:{mode:'pessimistic_write'}});
      const paymentReq = await manager.findOne(TpePaymentEntity, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!paymentReq) throw new NotFoundException('Demande de paiement introuvable');
      if (paymentReq.status === 'COMPLETED') {
        return {
          status: 'COMPLETED',
          orderId: paymentReq.orderId,
          clientId: order.clientId,
          paymentRequestId: paymentReq.id,
          replayed: true,
        };
      }
      if (paymentReq.status !== 'PENDING') {
        throw new ConflictException('Cette demande de paiement ne peut plus être confirmée');
      }

      if(paymentReq.method==='CASH'&&dto.cashReceived===undefined)throw new BadRequestException('Saisissez les espèces réellement remises.');
      if(paymentReq.method==='CARD_TPE'&&dto.cashReceived!==undefined)throw new BadRequestException('Aucune somme en espèces pour un paiement TPE.');
      if(paymentReq.method==='CASH'&&dto.tpeReference)throw new BadRequestException('Référence TPE non applicable aux espèces.');
      const tpeRef = dto.tpeReference?.trim() || null;
      const paymentMethod = paymentReq.method === 'CASH' ? 'especes' : 'carte_sur_place';
      const requestKey = randomUUID();

      const recorded = await this.orders.recordPayment(
        paymentReq.orderId,
        req.user.id,
        paymentMethod,
        Number(paymentReq.initialAmount),
        requestKey,
        Number(paymentReq.tipAmount),
        manager,
        tpeRef,
        dto.cashReceived,
      );

      paymentReq.status = 'COMPLETED';
      paymentReq.confirmedByUserId = req.user.id;
      paymentReq.confirmedAt = new Date();
      paymentReq.tpeReference = tpeRef;
      await manager.save(TpePaymentEntity, paymentReq);
      await manager.insert(NotificationEntity,{eventKey:`server.payment.confirm.${paymentReq.id}`,kind:"payment_completed",title:"Paiement confirmé",message:`Commande ${order.reference} réglée.`,resourceId:order.id,recipientRole:"serveur",recipientUserId:null,readAt:null});

      return {
        ...recorded,
        paymentRequestId: paymentReq.id,
        tpeReference: tpeRef,
        status: 'COMPLETED',
        orderStatus: recorded.status,
        clientId: order.clientId,
      };
    });
  }

  @Post(':id/fail')
  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('serveur', 'gerant')
  failPayment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: FailTpePaymentDto,
    @Req() req: AuthRequest,
  ) {
    return this.db.transaction(async (manager) => {
      const paymentReq = await manager.findOne(TpePaymentEntity, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!paymentReq) throw new NotFoundException('Demande de paiement introuvable');
      if (paymentReq.status !== 'PENDING') {
        throw new ConflictException('Cette demande de paiement n’est plus en attente');
      }

      const nextStatus = dto.status ?? 'FAILED';
      paymentReq.status = nextStatus;
      paymentReq.confirmedByUserId = req.user.id;
      paymentReq.confirmedAt = new Date();
      await manager.save(TpePaymentEntity, paymentReq);

      const order = await manager.findOneByOrFail(OrderEntity, { id: paymentReq.orderId });
      await manager.insert(NotificationEntity, {
        eventKey: `tpe.failed.${paymentReq.id}`,
        kind: 'payment_failed',
        title: nextStatus === 'CANCELLED' ? 'Paiement annulé' : 'Paiement TPE refusé',
        message: `Commande ${order.reference} (${paymentReq.method})`,
        resourceId: order.id,
        recipientUserId: order.clientId ?? null,
        recipientRole: order.clientId ? null : 'gerant',
      });

      return {
        status: nextStatus,
        orderId: order.id,
        clientId: order.clientId,
        paymentRequestId: paymentReq.id,
      };
    });
  }
}
