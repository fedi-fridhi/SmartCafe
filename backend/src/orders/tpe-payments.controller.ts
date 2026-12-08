import { Body, ConflictException, Controller, Get, NotFoundException, Param, ParseIntPipe, Post, Req, UseGuards } from '@nestjs/common';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import type { Request } from 'express';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { NotificationEntity } from '../notifications/notification.entity.js';
import { OrderEntity } from './order.entity.js';
import { OrdersService } from './orders.service.js';
import { TpePaymentEntity, type TpePaymentMethod } from './tpe-payment.entity.js';

class RequestTpePaymentDto {
  @IsInt() @Min(1)
  orderId: number;

  @IsIn(['CASH', 'CARD_TPE'])
  method: TpePaymentMethod;

  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(999999)
  tip?: number;
}

class ConfirmTpePaymentDto {
  @IsOptional() @IsString() @Length(1, 80)
  tpeReference?: string;
}

class FailTpePaymentDto {
  @IsOptional() @IsIn(['FAILED', 'CANCELLED'])
  status?: 'FAILED' | 'CANCELLED';
}

type AuthRequest = Request & { user: { id: number; role: string } };

@Controller('payments')
@UseGuards(JwtCookieGuard, RolesGuard)
export class TpePaymentsController {
  constructor(
    private readonly db: DataSource,
    private readonly orders: OrdersService,
  ) {}

  @Post('request')
  @Roles('client', 'serveur', 'gerant')
  requestPayment(@Body() dto: RequestTpePaymentDto, @Req() req: AuthRequest) {
    const tip = Math.round((dto.tip ?? 0) * 100) / 100;
    return this.db.transaction(async (manager) => {
      const order = await manager.findOne(OrderEntity, {
        where: req.user.role === 'client' ? { id: dto.orderId, clientId: req.user.id } : { id: dto.orderId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!order) throw new NotFoundException('Commande introuvable');
      if (order.status !== 'servie' || !['non_paye', 'partiel'].includes(order.paymentStatus)) {
        throw new ConflictException('La commande doit être servie et présenter un solde à régler');
      }

      const existingPending = await manager.findOne(TpePaymentEntity, {
        where: { orderId: order.id, status: 'PENDING' },
        lock: { mode: 'pessimistic_write' },
      });
      if (existingPending) {
        if (existingPending.method === dto.method && Number(existingPending.tipAmount) === tip) {
          return { ...existingPending, clientId: order.clientId, replayed: true };
        }
        existingPending.status = 'CANCELLED';
        existingPending.confirmedAt = new Date();
        await manager.save(TpePaymentEntity, existingPending);
      }

      const [{ paid }] = await manager.query(
        "SELECT COALESCE(SUM(amount), 0) AS paid FROM payment_records WHERE order_id = ? AND kind = 'payment'",
        [order.id],
      );
      const remainingCents = Math.round(Number(order.total) * 100) - Math.round(Number(paid) * 100);
      if (remainingCents <= 0) throw new ConflictException('Commande déjà réglée');

      const initialAmount = remainingCents / 100;
      const totalAmount = Math.round((initialAmount + tip) * 100) / 100;
      const reference = 'PAY-' + randomUUID().replaceAll('-', '').toUpperCase();

      const entity = manager.create(TpePaymentEntity, {
        reference,
        orderId: order.id,
        tableId: order.tableId,
        requestedByUserId: req.user.id,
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
      return { ...saved, clientId: order.clientId };
    });
  }

  @Get('pending')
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
      );

      paymentReq.status = 'COMPLETED';
      paymentReq.confirmedByUserId = req.user.id;
      paymentReq.confirmedAt = new Date();
      paymentReq.tpeReference = tpeRef;
      await manager.save(TpePaymentEntity, paymentReq);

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
