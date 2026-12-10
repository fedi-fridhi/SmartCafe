import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional, Logger, type OnModuleInit, type OnModuleDestroy } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { createHash, createHmac, randomInt, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { normalizeGuestCode } from '../shared/guest-code.js';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { ProductEntity } from '../products/product.entity.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { OrderItemEntity } from './order-item.entity.js';
import { consumptionForOrder } from '../tables/consumption-policy.js';
import { OrderEntity, type OrderStatus } from './order.entity.js';
import { LoyaltyService } from '../loyalty/loyalty.service.js';
import { EmailService } from '../email/email.service.js';
import { PaymentRecordEntity } from './payment-record.entity.js';
import { NotificationEntity } from '../notifications/notification.entity.js';
import { CatalogCache } from '../products/catalog-cache.js';
import { paymentTipCents, cashTender } from './payment-money.js';
import { resolveCoffeeOption, type CoffeeOptionRow } from './order-options.js';
import { hashSecret, orderFingerprint, orderLimits, replayGuestCode, rejectRate, validateOrderLines, approvalLimits, approvalReason } from './order-protection.js';

import { approvalView, approvalDates, approvalDecisionNotification, outstandingCents, jsonValue, type ApprovalRow } from './order-approval.js';
import { LiveService } from '../live/live.service.js';
import { SocketService } from '../live/socket.service.js';

const transitions: Record<OrderStatus, OrderStatus[]> = {
  en_attente: ['acceptee', 'annulee'],
  acceptee: ['en_preparation', 'annulee'],
  en_preparation: ['prete', 'annulee'],
  prete: ['servie', 'annulee'],
  servie: [], // Payment has its own status and route; service status stays 'servie'.
  payee: [],
  annulee: [],
};

@Injectable()
export class OrdersService implements OnModuleInit, OnModuleDestroy {
  private approvalTimer?: ReturnType<typeof setInterval>;
  private approvalSweep?: Promise<void>;
  onModuleInit(){this.approvalTimer=setInterval(()=>{if(!this.approvalSweep)this.approvalSweep=this.expireApprovals().catch(()=>Logger.warn('Vérification des demandes indisponible','OrderApprovals')).finally(()=>{this.approvalSweep=undefined;});},15000);this.approvalTimer.unref();}
  async onModuleDestroy(){if(this.approvalTimer)clearInterval(this.approvalTimer);await this.approvalSweep;}
  constructor(
    @InjectRepository(OrderEntity) private readonly orders: Repository<OrderEntity>,
    @InjectRepository(OrderItemEntity) private readonly items: Repository<OrderItemEntity>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly loyalty: LoyaltyService,
    private readonly catalog: CatalogCache = new CatalogCache(),
    @Optional() private readonly live?: LiveService,
    @Optional() private readonly sockets?: SocketService,
    @Optional() private readonly email?: EmailService,
  ) {}

  /** Recette issue des encaissements vraiment enregistrés (moins les remboursements).
   * Les shifts sont évalués dans le fuseau horaire de la connexion MySQL.
   * Nuit: 18:00 de la date choisie jusqu'à 06:00 le lendemain.
   */
  async revenueForShift(day: string, shift: 'jour' | 'matin' | 'nuit') {
    const parsedDay = typeof day === 'string' ? new Date(`${day}T00:00:00Z`) : new Date(NaN);
    if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      !Number.isFinite(parsedDay.getTime()) || parsedDay.toISOString().slice(0, 10) !== day) {
      throw new BadRequestException('Date invalide (AAAA-MM-JJ)');
    }
    const nextDay = new Date(`${day}T00:00:00Z`);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    const tomorrow = nextDay.toISOString().slice(0, 10);
    const begin = shift === 'nuit' ? `${day} 18:00:00` : shift === 'matin' ? `${day} 06:00:00` : `${day} 00:00:00`;
    const end = shift === 'nuit' ? `${tomorrow} 06:00:00` : shift === 'matin' ? `${day} 18:00:00` : `${tomorrow} 00:00:00`;
    const rows: Array<{ received: string; refunded: string; payments: number; refunds: number }> = await this.dataSource.query(`
      SELECT COALESCE(SUM(CASE WHEN kind = 'payment' THEN amount ELSE 0 END), 0) AS received,
             COALESCE(SUM(CASE WHEN kind = 'refund' THEN amount ELSE 0 END), 0) AS refunded,
             COUNT(CASE WHEN kind = 'payment' THEN 1 END) AS payments,
             COUNT(CASE WHEN kind = 'refund' THEN 1 END) AS refunds
      FROM payment_records WHERE created_at >= ? AND created_at < ?
    `, [begin, end]);
    const row = rows[0];
    const received = Number(row?.received ?? 0);
    const refunded = Number(row?.refunded ?? 0);
    return { day, shift, begin, end, received, refunded,
      net: Math.round((received - refunded) * 100) / 100,
      payments: Number(row?.payments ?? 0), refunds: Number(row?.refunds ?? 0) };
  }

  async kitchen() {
    // Only the fields needed by the kitchen. Never return contact or financial data.
    // No order-to-reservation foreign key exists: guessing from the table would
    // attach unrelated customers to orders. Fall back to an anonymous label.
    const rows: Array<{id:number; reference:string; tableId:number; tableNumber:number; status:OrderStatus; createdAt:Date; customerName:string}> = await this.dataSource.query(`
      SELECT o.id, o.reference, o.table_id AS tableId, t.table_number AS tableNumber,
             o.status, o.created_at AS createdAt,
             COALESCE(NULLIF(TRIM(u.name), ''), NULLIF(TRIM(o.guest_name), ''), 'Client anonyme') AS customerName
      FROM orders o
      JOIN cafe_tables t ON t.id = o.table_id
      LEFT JOIN users u ON u.id = o.client_id
      WHERE o.status IN ('en_attente','acceptee','en_preparation','prete')
      ORDER BY o.created_at ASC, o.id ASC`);
    const items = rows.length ? await this.items.findBy({orderId:In(rows.map(o=>o.id))}) : [];
    const grouped = new Map<number, Array<{productName:string;quantity:number;productId:string}>>();
    for (const item of items) {
      const lines = grouped.get(item.orderId) ?? [];
      lines.push({productName:item.productName, quantity:item.quantity, productId:item.productId});
      grouped.set(item.orderId, lines);
    }
    return rows.map(o => ({id:o.id, reference:o.reference, tableId:o.tableId, tableNumber:o.tableNumber,
      customerName:o.customerName, status:o.status, createdAt:o.createdAt, items:grouped.get(o.id) ?? []}));
  }

  /** Agrège les encaissements/remboursements uniquement pour les commandes demandées. */
  private async paymentTotals(orderIds: number[]) {
    if (!orderIds.length) return new Map<number, { amount_paid: string | number; amount_refunded: string | number }>();
    const rows: Array<{ order_id: number; amount_paid: string | number; amount_refunded: string | number }> =
      await this.dataSource.query(
        `SELECT order_id,
          SUM(CASE WHEN kind = 'payment' THEN amount ELSE 0 END) AS amount_paid,
          SUM(CASE WHEN kind = 'refund' THEN amount ELSE 0 END) AS amount_refunded
         FROM payment_records WHERE order_id IN (${orderIds.map(() => '?').join(',')}) GROUP BY order_id`,
        orderIds,
      );
    return new Map(rows.map((row) => [Number(row.order_id), row]));
  }

  /** Enrichit les commandes avec le montant réellement réglé et leurs lignes. */
  private decorateOrders(
    orders: OrderEntity[],
    lines: OrderItemEntity[],
    paymentMap: Map<number, { amount_paid: string | number; amount_refunded: string | number }>,
  ) {
    return orders.map((order) => ({
      ...order,
      total: Number(order.total),
      // Old 'payee' rows predate receipts. These are identified explicitly, not fabricated receipts.
      paidAmount: order.status === 'payee' && !paymentMap.has(order.id)
        ? Number(order.total)
        : Math.max(0, Number(paymentMap.get(order.id)?.amount_paid ?? 0) - Number(paymentMap.get(order.id)?.amount_refunded ?? 0)),
      items: lines.filter((line) => line.orderId === order.id).map((line) => ({
        productId: line.productId, productName: line.productName, flavorName:line.flavorName??null,flavorPrice:line.flavorPrice==null?null:Number(line.flavorPrice),unitPrice: Number(line.unitPrice), quantity: line.quantity, lineTotal: Number(line.lineTotal),
      })),
    }));
  }

  async findAll(staffId?:number) {
    const orders = await this.orders.find({ order: { createdAt: 'DESC' } });
    const orderIds = orders.map((order) => order.id);
    const [lines, paymentMap] = await Promise.all([
      orderIds.length ? this.items.findBy({ orderId: In(orderIds) }) : Promise.resolve([] as OrderItemEntity[]),
      this.paymentTotals(orderIds),
    ]);
    const result=this.decorateOrders(orders, lines, paymentMap);
    if(staffId===undefined)return result;
    const archived=await this.dataSource.query("SELECT order_id FROM order_staff_archive WHERE user_id=? AND role='serveur'",[staffId]);
    const ids=new Set(archived.map((r:{order_id:number})=>Number(r.order_id)));return result.map(o=>({...o,staffArchived:ids.has(o.id)}));
  }

  /** Suivi visiteur par nom complet + code privé, sans référence à saisir.
   * Le code est généré cryptographiquement, haché et jamais stocké en clair.
   * Les anciens codes hexadécimaux restent acceptés. */
  async verifyGuestOrder(guestName: string, trackingToken: string) {
    const name = guestName.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');
    const code = normalizeGuestCode(trackingToken);
    if (name.length < 2 || !(/^[A-HJ-NP-Z2-9]{10}$/.test(code) || /^[A-F0-9]{64}$/.test(code))) {
      throw new NotFoundException('Nom ou code incorrect');
    }
    const hash = createHash('sha256').update(code).digest('hex');
    const order = await this.orders.createQueryBuilder('o')
      .addSelect('o.guestTrackingHash')
      .where('o.guestTrackingHash = :hash', { hash })
      .andWhere('o.clientId IS NULL')
      .getOne();
    if (!order || (order.guestName ? order.guestName.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr') !== name : code.length !== 64) ||
      !order.guestTrackingHash || !timingSafeEqual(Buffer.from(order.guestTrackingHash, 'hex'), Buffer.from(hash, 'hex'))) {
      throw new NotFoundException('Nom ou code incorrect');
    }
    return order;
  }

  async trackGuestOrder(guestName: string, trackingToken: string) {
    const order = await this.verifyGuestOrder(guestName, trackingToken);
    const [lines, paid, requests] = await Promise.all([
      this.items.findBy({orderId: order.id}), this.paymentTotals([order.id]),
      this.dataSource.query('SELECT reference, status, method, total_amount AS totalAmount FROM tpe_payment_requests WHERE order_id=? ORDER BY id DESC LIMIT 1',[order.id]),
    ]);
    const consumption=await consumptionForOrder(this.dataSource,order.id);
    const [occupation]=await this.dataSource.query("SELECT 1 active FROM cafe_tables t JOIN orders o ON o.table_id=t.id AND o.occupancy_started_at=t.occupied_since WHERE o.id=? AND t.status='occupee' AND t.archived=0",[order.id]);
    const payment = paid.get(order.id);
    const paidAmount = order.status === 'payee' && !payment ? Number(order.total) : Math.max(0,Number(payment?.amount_paid ?? 0)-Number(payment?.amount_refunded ?? 0));
    return {
      reference: order.reference, guestName: order.guestName, status: order.status, paymentStatus: order.paymentStatus,
      total: Number(order.total), paidAmount, consumption, activeOccupation:!!occupation, paymentRequest: requests[0] ?? null, createdAt: order.createdAt,
      items: lines.map(line => ({ productName: line.productName, quantity: line.quantity, unitPrice: Number(line.unitPrice) })),
    };
  }

  /** Justificatif de caisse basé sur les paiements enregistrés, pas sur une transaction bancaire. */
  async getReceipt(id: number, userId: number, role: string) {
    const order = await this.orders.findOneBy({ id });
    if (!order || (role === 'client' && order.clientId !== userId) || (role === 'guest' && order.clientId !== null)) throw new NotFoundException('Justificatif introuvable');
    const [payments, lines, table, customer] = await Promise.all([
      this.dataSource.getRepository(PaymentRecordEntity).find({ where: { orderId: id }, order: { createdAt: 'ASC' } }),
      this.items.findBy({ orderId: id }),
      this.dataSource.query('SELECT table_number FROM cafe_tables WHERE id=?',[order.tableId]),
      order.clientId?this.dataSource.query('SELECT name FROM users WHERE id=?',[order.clientId]):Promise.resolve([]),
    ]);
    const net = payments.reduce((sum, payment) => sum + (payment.kind === 'refund' ? -1 : 1) * Math.round(Number(payment.amount) * 100), 0);
    return {
      reference: order.reference, customerName:customer[0]?.name??order.guestName??null, tableNumber: Number(table[0].table_number), createdAt: order.createdAt, status: order.status,
      paymentStatus: order.paymentStatus, total: Number(order.total),
      paidAmount: net / 100, remaining: Math.max(0, Math.round(Number(order.total) * 100) - net) / 100,
      items: lines.map(item => ({ name: item.productName, quantity: item.quantity, unitPrice: Number(item.unitPrice), total: Number(item.lineTotal) })),
      payments: payments.map(payment => ({ id: payment.id, kind: payment.kind, tip: Number(payment.tip), amount: Number(payment.amount), method: payment.method, tpeReference: payment.tpeReference ?? null, recordedByName:payment.recordedByName??null, cashReceived:payment.cashReceived==null?null:Number(payment.cashReceived), cashChange:payment.cashChange==null?null:Number(payment.cashChange), createdAt: payment.createdAt })),
      disclaimer: 'Justificatif de gestion interne — aucun paiement bancaire initié par SmartCafé.',
    };
  }

  async findForClient(clientId: number) {
    const orders = await this.orders.find({ where: { clientId }, order: { createdAt: 'DESC' } });
    const orderIds = orders.map((order) => order.id);
    const [lines, paymentMap] = await Promise.all([
      orderIds.length ? this.items.findBy({ orderId: In(orderIds) }) : Promise.resolve([] as OrderItemEntity[]),
      this.paymentTotals(orderIds),
    ]);
    const activeIds = orders.filter(o=>o.status==='servie' && ['non_paye','partiel'].includes(o.paymentStatus)).map(o=>o.id);
    const latest = activeIds.length ? await this.dataSource.query(`SELECT p.order_id AS orderId,p.reference,p.status,p.method,p.total_amount AS totalAmount
      FROM tpe_payment_requests p JOIN (SELECT MAX(id) AS id FROM tpe_payment_requests WHERE order_id IN (${activeIds.map(()=>'?').join(',')}) GROUP BY order_id) q ON q.id=p.id`,activeIds) : [];
    const requests = new Map<number,{reference:string;status:string;method:string;totalAmount:number}>(latest.map((row:any)=>[Number(row.orderId),{reference:row.reference,status:row.status,method:row.method,totalAmount:Number(row.totalAmount)}]));
    return this.decorateOrders(orders, lines, paymentMap).map(o=>({...o,paymentRequest:requests.get(o.id)??null}));
  }

  /** Décrémente les stocks suivis en une seule requête, après verrouillage des produits. */
  private async decrementStocks(manager: EntityManager, products: ProductEntity[], quantities: Map<string, number>) {
    const updates = products
      .map((product) => {
        const current = product.stockQuantity;
        return current === null ? null : { id: product.id, value: current - (quantities.get(product.id) ?? 0) };
      })
      .filter((update): update is { id: string; value: number } => update !== null);
    if (!updates.length) return;
    const cases = updates.map(() => 'WHEN ? THEN ?').join(' ');
    await manager.query(
      `UPDATE products SET stock_quantity = CASE id ${cases} ELSE stock_quantity END WHERE id IN (${updates.map(() => '?').join(',')})`,
      [...updates.flatMap((update) => [update.id, update.value]), ...updates.map((update) => update.id)],
    );
  }

  async create(dto: CreateOrderDto, userId: number | null, role: string | null) {
    return this.createInternal(dto,userId,role);
  }
  private async createInternal(dto: CreateOrderDto, userId: number | null, role: string | null, approval?:{id:number;managerId:number;row:ApprovalRow;code:string}) {
    const isStaff=role==='gerant'||role==='serveur';
    if(!isStaff&&role!==null&&role!=='client')throw new ForbiddenException('Action non autorisée');
    if(dto.largeOrderReason&&role!=='gerant')throw new ForbiddenException('Exception réservée au personnel');
    const exception=role==='gerant'&&!!dto.largeOrderReason?.trim();
    const quantities=validateOrderLines(dto,true), caps=orderLimits(), policy=approvalLimits();
    if(role===null&&(!dto.guestName||dto.guestName.trim().length<2))throw new BadRequestException('Indiquez votre nom complet');
    if(!approval&&!isStaff&&(!dto.requestKey||!dto.tableCode))throw new BadRequestException('Vérifiez votre e-mail et votre autorisation de table.');
    const key=dto.requestKey??randomUUID();
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key))throw new BadRequestException('Identifiant de tentative invalide');
    const fingerprint=approval?.row.request_hash??orderFingerprint(dto);
    let committed=false;
    const runner = this.dataSource.createQueryRunner();
    await runner.connect(); await runner.startTransaction('READ COMMITTED');
    try {
      const tables = await runner.manager.query('SELECT * FROM cafe_tables WHERE id = ? FOR UPDATE', [dto.tableId]);
      if (!tables[0] || tables[0].archived) throw new NotFoundException('Table introuvable');
      if (tables[0].status === 'indisponible' || tables[0].status === 'en_nettoyage') throw new ConflictException('Table indisponible pour une commande');
      if (tables[0].cleanliness !== 'propre') throw new ConflictException('Table non nettoyée');
      const table=tables[0];
      if(exception&&(table.status!=='occupee'||!table.occupied_since))throw new ConflictException('Installez le client à la table avant la commande exceptionnelle.');
      const scope=approval?.row.scope_hash??hashSecret(isStaff?`staff:${userId}:${dto.tableId}`:role==='client'?`client:${userId}:${dto.tableId}:${hashSecret(dto.tableCode!)}`:`guest:${dto.tableId}:${hashSecret(dto.tableCode!)}`);
      let verifiedOrderEmail:string|null=null;let verifiedOrderName:string|undefined;
      if(!isStaff){
        const [access]=await runner.manager.query(`SELECT a.token_hash,a.email FROM table_email_access a LEFT JOIN users u ON u.email=a.email WHERE a.table_id=? AND a.occupation_started_at=? AND a.token_hash=? AND a.client_id <=> ? AND a.expires_at>UTC_TIMESTAMP(3) AND ((a.client_id IS NULL AND u.id IS NULL) OR (u.id=a.client_id AND u.active=1 AND u.role='client')) FOR UPDATE`,[dto.tableId,table.occupied_since,approval?approval.row.access_hash:hashSecret(dto.tableCode!),role==='client'?userId:null]);
        if(table.status!=='occupee'||!table.occupied_since||!access||access.token_hash!==(approval?approval.row.access_hash:hashSecret(dto.tableCode!)))throw new ForbiddenException('Autorisation de table invalide ou expirée. Vérifiez votre e-mail.');
        if(role===null)verifiedOrderEmail=access.email??null;
      }
      let lockedApproval:ApprovalRow|undefined;
      if(approval){
        [lockedApproval]=await runner.manager.query(`SELECT a.*,${approvalDates('a')} FROM order_approvals a WHERE a.id=? FOR UPDATE`,[approval.id]);
        if(!lockedApproval||lockedApproval.status!=='approved'||lockedApproval.order_id||Number(lockedApproval.is_expired)===1||table.status!=='occupee'||!table.occupied_since||new Date(lockedApproval.occupation_started_at).getTime()!==new Date(table.occupied_since).getTime())throw new ConflictException('Demande expirée ou déjà traitée');
        const expected=this.exceptionCodeHash(lockedApproval,approval.code);
        if(!lockedApproval.code_hash||Number(lockedApproval.code_expired)!==0||Number(lockedApproval.code_attempts)>=3||!timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(lockedApproval.code_hash,'hex'))){
          await runner.manager.query('UPDATE order_approvals SET code_attempts=LEAST(3,code_attempts+1) WHERE id=?',[approval.id]);
          await runner.commitTransaction();committed=true;throw new ForbiddenException('Code invalide, expiré ou bloqué.');
        }
        if(role==='client') {const [client]=await runner.manager.query("SELECT id FROM users WHERE id=? AND role='client' AND active=1 FOR UPDATE",[userId]);if(!client)throw new ForbiddenException('Compte client indisponible');}
      }
      const [prior]=await runner.manager.query('SELECT scope_hash,request_hash,order_id FROM order_submissions WHERE request_key=?',[key]);
      if(prior){
        if(prior.scope_hash!==scope||prior.request_hash!==fingerprint)throw new ConflictException('Cette tentative correspond à une autre commande.');
        const order=await runner.manager.findOneBy(OrderEntity,{id:Number(prior.order_id)});
        if(!order)throw new ConflictException('Commande précédente indisponible');
        const lines=await runner.manager.findBy(OrderItemEntity,{orderId:order.id});
        await runner.commitTransaction(); committed=true;
        return {id:order.id,reference:order.reference,guestName:order.guestName,tableId:order.tableId,clientId:order.clientId,status:order.status,paymentStatus:order.paymentStatus,createdAt:order.createdAt,total:Number(order.total),items:lines,replayed:true,...(role===null?{trackingToken:replayGuestCode(key,scope)}:{})};
      }
      if(!approval){
        const [previousApproval]:ApprovalRow[]=await runner.manager.query(`SELECT a.*,${approvalDates('a')} FROM order_approvals a WHERE a.request_key=?`,[key]);
        if(previousApproval){if(previousApproval.scope_hash!==scope||previousApproval.request_hash!==fingerprint)throw new ConflictException('Cette tentative correspond à une autre commande.');await runner.commitTransaction();committed=true;return {approval:approvalView(previousApproval),replayed:true};}
      }
      // The same table lock serializes creation and exceptional approval across instances.
      if(!approval&&role==='client')await runner.manager.query('SELECT id FROM users WHERE id=? FOR UPDATE',[userId]);
      const [pending]=await runner.manager.query("SELECT COUNT(*) n FROM orders WHERE table_id=? AND (occupancy_started_at=? OR occupancy_started_at IS NULL) AND status IN ('en_attente','acceptee','en_preparation','prete')",[dto.tableId,table.occupied_since]);
      const [queued]=await runner.manager.query("SELECT COUNT(*) n,COALESCE(SUM(amount),0) AS amount FROM order_approvals WHERE table_id=? AND occupation_started_at=? AND (status='pending' OR (status='approved' AND order_id IS NULL)) AND expires_at>UTC_TIMESTAMP(3) AND id<>?",[dto.tableId,table.occupied_since,approval?.id??0]);
      if(Number(pending.n)+Number(queued.n)>=caps.pending)rejectRate();
      if(!approval){
        // Count submitted approvals even if rejected/expired; do not count their eventual order twice.
        const rateQuery=(client:boolean)=>{const condition=client?'client_id=?':'table_id=? AND occupation_started_at=?';return `SELECT COUNT(*) AS ten,SUM(created_at>=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 1 MINUTE)) AS minute FROM (SELECT created_at FROM order_submissions s WHERE ${condition} AND created_at>=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 10 MINUTE) AND NOT EXISTS(SELECT 1 FROM order_approvals a WHERE a.request_key=s.request_key) UNION ALL SELECT created_at FROM order_approvals WHERE ${condition} AND created_at>=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 10 MINUTE)) submissions`;};
        const [rates]=await runner.manager.query(rateQuery(false),[dto.tableId,table.occupied_since,dto.tableId,table.occupied_since]);
        if(Number(rates.ten)>=caps.tenMinutes||Number(rates.minute)>=caps.minute)rejectRate();
        if(role==='client'){
          const [clientRates]=await runner.manager.query(rateQuery(true),[userId,userId]);
          if(Number(clientRates.ten)>=caps.tenMinutes||Number(clientRates.minute)>=caps.minute)rejectRate();
        }
      }
      // Verrouiller dans un ordre stable évite les ventes simultanées au-delà du stock.
      const ids = [...quantities.keys()].sort();
      const products: ProductEntity[] = await runner.manager.getRepository(ProductEntity)
        .createQueryBuilder('product').where('product.id IN (:...ids)', { ids })
        .orderBy('product.id', 'ASC').setLock('pessimistic_write').getMany();
      if (products.length !== ids.length || products.some(product => !product.available || product.archived))
        throw new ConflictException('Produit indisponible');
      for (const product of products) {
        const requested = quantities.get(product.id) ?? 0;
        if (product.stockQuantity !== null && product.stockQuantity < requested)
          throw new ConflictException(`Stock insuffisant pour ${product.name}`);
      }
      const productMap = new Map(products.map((product) => [product.id, product]));
      const flavoredIds=[...new Set(dto.items.filter(item=>item.option&&item.option!=='standard').map(item=>item.productId))].sort();
      const availableFlavors:CoffeeOptionRow[]=flavoredIds.length?await runner.manager.query(`SELECT f.id,f.name,f.price,f.legacy_key AS legacyKey,a.product_id AS productId FROM coffee_flavors f JOIN coffee_flavor_products a ON a.flavor_id=f.id AND a.active=1 WHERE f.active=1 AND a.product_id IN (${flavoredIds.map(()=>'?').join(',')}) ORDER BY f.id,a.product_id FOR UPDATE`,flavoredIds):[];
      const pricedLines = dto.items.map((item) => {
        const product = productMap.get(item.productId);
        if (!product) throw new NotFoundException(`Produit ${item.productId} introuvable`);
        const option=item.option??'standard';
        if(option!=='standard'&&product.category!=='cafes')throw new BadRequestException('Personnalisation réservée aux cafés');
        const extra=option==='standard'?null:resolveCoffeeOption(availableFlavors,product.id,option);
        if(option!=='standard'&&!extra)throw new ConflictException('Arôme indisponible pour ce café. Actualisez votre panier.');
        const surcharge=extra?Number(extra.price):0;
        const cents=Math.round(Number(product.price)*100)+Math.round(surcharge*100);
        if(!Number.isSafeInteger(cents)||cents<0||cents>999999)throw new BadRequestException('Prix du café avec personnalisation invalide');
        const unitPrice=cents/100;
        const label=extra?`${product.name} · ${extra.name}`:product.name;
        if (label.length > 100) throw new BadRequestException('Nom du produit trop long avec son option');
        return { productId: product.id, productName: label, unitPrice, flavorName:extra?.name??null,flavorPrice:extra?surcharge:null,unitCost: extra || product.costPrice === null || product.costPrice === undefined ? null : Number(product.costPrice), quantity: item.quantity, lineTotal: Math.round(unitPrice * item.quantity * 100) / 100 };
      });
      const totalCents=pricedLines.reduce((sum,line)=>sum+Math.round(Number(line.lineTotal)*100),0);
      const balance=await outstandingCents(runner.manager,dto.tableId,table.occupied_since);
      const queuedCents=Math.round(Number(queued.amount)*100);
      const reason=approvalReason(quantities,balance+queuedCents,totalCents,exception);
      const preview=pricedLines.map(({productName,quantity,unitPrice,lineTotal})=>({productName,quantity,unitPrice,lineTotal}));
      if(lockedApproval){
        if(totalCents!==Math.round(Number(lockedApproval.amount)*100)||JSON.stringify(preview)!==JSON.stringify(jsonValue<typeof preview>(lockedApproval.preview_json).map(({productName,quantity,unitPrice,lineTotal})=>({productName,quantity,unitPrice,lineTotal})))||balance+queuedCents>Math.round(Number(lockedApproval.balance)*100))throw new ConflictException('Prix ou solde modifié : nouvelle demande nécessaire.');
      } else if(reason&&!exception){
        if(table.status!=='occupee'||!table.occupied_since)throw new ConflictException('Installez le client à la table avant de demander une validation.');
        if(Number(queued.n)>=1)throw new ConflictException('Une demande est déjà en attente pour cette table.');
        let name=dto.guestName?.trim()||'Commande du personnel';
        if(userId){const [u]=await runner.manager.query('SELECT name FROM users WHERE id=?',[userId]);name=u?.name??name;}
        const result=await runner.manager.query(`INSERT INTO order_approvals(request_key,scope_hash,request_hash,table_id,occupation_started_at,access_hash,client_id,staff_id,customer_name,guest_name,items_json,preview_json,amount,balance,reason,expires_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,DATE_ADD(UTC_TIMESTAMP(3),INTERVAL ? MINUTE),UTC_TIMESTAMP(3))`,[key,scope,fingerprint,dto.tableId,table.occupied_since,isStaff?null:hashSecret(dto.tableCode!),role==='client'?userId:null,isStaff?userId:null,name,role===null?dto.guestName?.trim():null,JSON.stringify(dto.items),JSON.stringify(preview),totalCents/100,(balance+queuedCents)/100,reason,policy.expiry]);
        const [row]:ApprovalRow[]=await runner.manager.query(`SELECT a.*,${approvalDates('a')} FROM order_approvals a WHERE a.id=?`,[result.insertId]);
        await runner.manager.insert(NotificationEntity,{eventKey:`approval.request.${row.id}`,kind:'approval_requested',title:'Validation de commande nécessaire',message:`Table ${table.table_number} : ${((balance+queuedCents+totalCents)/100).toFixed(2)} DT cumulés.`,resourceId:row.id,recipientRole:'gerant',recipientUserId:null,readAt:null});
        await runner.manager.insert(NotificationEntity,{eventKey:`approval.server.${row.id}`,kind:'approval_requested',title:'Autorisation de commande',message:`Table ${table.table_number} : validation du gérant requise.`,resourceId:row.id,recipientRole:'serveur',recipientUserId:null,readAt:null});
        await runner.commitTransaction();committed=true;
        return {approval:approvalView({...row,table_number:table.table_number})};
      }
      // Set and capture the occupation marker while the table lock is still held.
      await runner.manager.query("UPDATE cafe_tables SET occupied_since=CASE WHEN status='occupee' THEN COALESCE(occupied_since,UTC_TIMESTAMP(3)) ELSE UTC_TIMESTAMP(3) END, status='occupee' WHERE id=?", [dto.tableId]);
      const [occupation]=await runner.manager.query('SELECT occupied_since AS started FROM cafe_tables WHERE id=?',[dto.tableId]);
      const guestToken = role === null ? replayGuestCode(key,scope) : null;
      const order = await runner.manager.save(OrderEntity, runner.manager.create(OrderEntity, { reference: `CMD-${randomBytes(5).toString('hex').toUpperCase()}`, tableId: dto.tableId, occupancyStartedAt:occupation.started, serverId: role === 'serveur' ? userId : null, clientId: role === 'client' ? userId : null, guestName: role === null ? (dto.guestName ?? null) : null, guestTrackingHash: guestToken ? createHash('sha256').update(guestToken).digest('hex') : null, status: 'en_attente', paymentStatus: 'non_paye', total: 0 }));
      const lines=pricedLines.map(line=>runner.manager.create(OrderItemEntity,{...line,orderId:order.id}));
      await runner.manager.save(OrderItemEntity, lines);
      await this.decrementStocks(runner.manager, products, quantities);
      for(const product of products){
        if(product.stockQuantity===null)continue;
        const remaining=product.stockQuantity-(quantities.get(product.id)??0);
        if((product.stockQuantity>5&&remaining<=5)||(product.stockQuantity>0&&remaining===0))await runner.manager.insert(NotificationEntity,{eventKey:`stock.${order.id}.${product.id}`,kind:'stock_low',title:remaining===0?'Stock épuisé':'Stock faible',message:`${product.name} : ${remaining} restant(s).`,recipientRole:'gerant',recipientUserId:null,resourceId:null,readAt:null});
      }
      order.total = totalCents / 100;
      await runner.manager.save(OrderEntity, order);
      
// Notification Barista
await runner.manager.save(NotificationEntity, runner.manager.create(NotificationEntity, {
  eventKey: `barista.order.created.${order.id}`,
  kind: 'order_created',
  title: 'Nouvelle commande reçue',
  message: `Commande ${order.reference} en attente de préparation (table ${tables[0].table_number}).`,
  resourceId: order.id,
  recipientUserId: null,
  recipientRole: 'barista',
  readAt: null,
}));

// Notification Serveur
await runner.manager.save(NotificationEntity, runner.manager.create(NotificationEntity, {
  eventKey: `serveur.order.created.${order.id}`,
  kind: 'order_created',
  title: 'Nouvelle commande',
  message: `Nouvelle commande ${order.reference} pour la table ${tables[0].table_number}.`,
  resourceId: order.id,
  recipientUserId: null,
  recipientRole: 'serveur',
  readAt: null,
}));

      await runner.manager.query('INSERT INTO order_submissions(request_key,scope_hash,request_hash,table_id,occupation_started_at,client_id,order_id,staff_id,exception_reason,created_at) VALUES (?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(3))',[key,scope,fingerprint,dto.tableId,occupation.started,role==='client'?userId:null,order.id,isStaff?userId:null,lockedApproval?`Validation #${lockedApproval.id}`:exception?dto.largeOrderReason!.trim():null]);
      if(lockedApproval&&approval){
        await runner.manager.query("UPDATE order_approvals SET order_id=?,code_hash=NULL WHERE id=? AND status='approved' AND order_id IS NULL",[order.id,lockedApproval.id]);
        await approvalDecisionNotification(runner.manager,lockedApproval,'approved');
      }
      if(this.email){
        if(role==='client') {const [verified]=await runner.manager.query('SELECT u.email,u.name FROM users u JOIN user_email_verifications v ON v.user_id=u.id AND v.email=u.email AND v.verified_at IS NOT NULL WHERE u.id=? AND u.active=1 AND u.role=\'client\'',[userId]);verifiedOrderEmail=verified?.email??null;verifiedOrderName=verified?.name;}
        if(verifiedOrderEmail)await this.email.enqueueOrder(runner.manager,order,verifiedOrderEmail,table.table_number,lines,guestToken??undefined,verifiedOrderName);
      }
      await runner.commitTransaction(); committed=true;this.email?.kick();
      await this.catalog.invalidate().catch(()=>{});
      return { id: order.id, reference: order.reference, guestName: order.guestName, tableId: order.tableId, clientId: order.clientId, status: order.status, paymentStatus: order.paymentStatus, createdAt: order.createdAt, total: Number(order.total), items: lines, ...(guestToken ? { trackingToken: guestToken } : {}) };
    } catch (error) { if(!committed)await runner.rollbackTransaction(); if((error as {code?:string})?.code==='ER_DUP_ENTRY')throw new ConflictException('Tentative de commande déjà utilisée.'); throw error; } finally { await runner.release(); }
  }

  private async approvalRow(id:number):Promise<ApprovalRow|undefined>{const [row]=await this.dataSource.query(`SELECT a.*,t.table_number,${approvalDates('a')} FROM order_approvals a JOIN cafe_tables t ON t.id=a.table_id WHERE a.id=?`,[id]);return row;}
  private emitApproval(row:ApprovalRow){this.live?.changed();this.sockets?.notifyRooms(['role:gerant','role:serveur',...(row.client_id?[`user:${row.client_id}`]:row.staff_id?[`user:${row.staff_id}`]:[`guest:approval:${row.id}`])],'approval.updated');}
  async approvalsForManager(){await this.expireApprovals();const rows:ApprovalRow[]=await this.dataSource.query(`SELECT a.*,t.table_number,${approvalDates('a')} FROM order_approvals a JOIN cafe_tables t ON t.id=a.table_id WHERE a.status='pending' OR (a.status='approved' AND a.order_id IS NULL) OR a.created_at>=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 1 DAY) ORDER BY (a.status='pending') DESC,a.id DESC LIMIT 100`);return rows.map(row=>({...approvalView(row),decidedBy:row.decided_by}));}
  async approvalsForUser(userId:number){const rows:ApprovalRow[]=await this.dataSource.query(`SELECT a.*,t.table_number,${approvalDates('a')} FROM order_approvals a JOIN cafe_tables t ON t.id=a.table_id WHERE a.client_id=? OR a.staff_id=? ORDER BY a.id DESC LIMIT 20`,[userId,userId]);return rows.map(row=>approvalView((row.status==='pending'||(row.status==='approved'&&!row.order_id))&&Number(row.is_expired)===1?{...row,status:'expired'}:row));}
  async guestApproval(id:number){const row=await this.approvalRow(id);if(!row||row.client_id||row.staff_id)throw new NotFoundException('Demande indisponible');const order=row.order_id?await this.orders.findOneBy({id:row.order_id}):null;if(order){const [table]=await this.dataSource.query('SELECT status,occupied_since FROM cafe_tables WHERE id=?',[row.table_id]);if(order.status==='annulee'||(['paye','rembourse'].includes(order.paymentStatus)&&(!table||table.status!=='occupee'||new Date(table.occupied_since).getTime()!==new Date(row.occupation_started_at).getTime())))return null;}const {orderId:_,...view}=approvalView((row.status==='pending'||(row.status==='approved'&&!row.order_id))&&Number(row.is_expired)===1?{...row,status:'expired'}:row);return {...view,...(order?{reference:order.reference,guestName:row.guest_name,trackingToken:replayGuestCode(row.request_key,row.scope_hash)}:{})};}
  async decideApproval(id:number,managerId:number,accept:boolean,reason?:string){
    const row=await this.approvalRow(id);if(!row)throw new NotFoundException('Demande introuvable');
    if(row.status!=='pending')return {approval:approvalView(row),replayed:true};
    if(!accept){await this.finishApproval(row,'refused',managerId,reason);return {approval:approvalView((await this.approvalRow(id))!)};}
    if(Number(row.is_expired)===1){await this.finishApproval(row,'expired',null);return {approval:approvalView((await this.approvalRow(id))!)};}
    await this.dataSource.transaction('READ COMMITTED',async m=>{
      const [table]=await m.query('SELECT status,occupied_since,archived FROM cafe_tables WHERE id=? FOR UPDATE',[row.table_id]);
      const [current]:ApprovalRow[]=await m.query(`SELECT a.*,${approvalDates('a')} FROM order_approvals a WHERE a.id=? FOR UPDATE`,[id]);
      if(current?.status!=='pending')return;
      if(Number(current.is_expired)===1||!table||table.archived||table.status!=='occupee'||new Date(table.occupied_since).getTime()!==new Date(current.occupation_started_at).getTime())throw new ConflictException('Occupation ou demande expirée');
      await m.query("UPDATE order_approvals SET status='approved',decided_by=?,decided_at=UTC_TIMESTAMP(3) WHERE id=?",[managerId,id]);
      if(current.client_id||current.staff_id)await m.insert(NotificationEntity,{eventKey:`approval.customer.authorized.${id}`,kind:'approval_authorized',title:'Autorisation accordée',message:'Demandez le code exceptionnel au serveur.',resourceId:id,recipientUserId:current.client_id??current.staff_id,recipientRole:null,readAt:null});
      await m.insert(NotificationEntity,{eventKey:`approval.authorized.${id}`,kind:'approval_authorized',title:'Autorisation accordée',message:'Le serveur peut délivrer le code exceptionnel.',resourceId:id,recipientRole:'serveur',recipientUserId:null,readAt:null});
    });const after=(await this.approvalRow(id))!;this.emitApproval(after);return {approval:approvalView(after)};
  }
  private exceptionCodeHash(row:ApprovalRow,code:string){const secret=process.env.JWT_SECRET;if(!secret)throw new Error('JWT_SECRET absent');return createHmac('sha256',secret).update(`approval-code:${row.id}:${row.scope_hash}:${row.request_hash}:${code}`).digest('hex');}
  async issueApprovalCode(id:number,staffId:number){
    const row=await this.approvalRow(id);if(!row)throw new NotFoundException('Demande introuvable');
    const code=await this.dataSource.transaction('READ COMMITTED',async m=>{
      const [table]=await m.query('SELECT status,occupied_since,archived FROM cafe_tables WHERE id=? FOR UPDATE',[row.table_id]);
      const [current]:ApprovalRow[]=await m.query(`SELECT a.*,${approvalDates('a')} FROM order_approvals a WHERE a.id=? FOR UPDATE`,[id]);
      if(!current||current.status!=='approved'||current.order_id||Number(current.is_expired)||!table||table.archived||table.status!=='occupee'||new Date(table.occupied_since).getTime()!==new Date(current.occupation_started_at).getTime())throw new ConflictException('Autorisation indisponible');
      if(Number(current.code_issues)>=3||Number(current.code_attempts)>=3)throw new ForbiddenException('Limite de délivrance atteinte');
      let value:string;do {value=randomInt(0,1000000).toString().padStart(6,'0');}while(this.exceptionCodeHash(current,value)===current.code_hash);
      await m.query('UPDATE order_approvals SET code_hash=?,code_expires_at=LEAST(expires_at,DATE_ADD(UTC_TIMESTAMP(3),INTERVAL 5 MINUTE)),code_issues=code_issues+1,code_issued_by=? WHERE id=?',[this.exceptionCodeHash(current,value),staffId,id]);return value;
    });this.emitApproval(row);return {code};
  }
  async confirmApproval(id:number,userId:number|null,guestId:number|null,code:string){
    const row=await this.approvalRow(id);if(!row||(userId===null?(guestId!==id||row.client_id!==null||row.staff_id!==null):(row.client_id!==userId&&row.staff_id!==userId)))throw new NotFoundException('Demande introuvable');
    if(row.order_id)return {approval:approvalView(row),replayed:true};
    if(row.status!=='approved'||Number(row.is_expired))throw new ConflictException('Autorisation indisponible');
    const dto:CreateOrderDto={tableId:row.table_id,requestKey:row.request_key,guestName:row.guest_name??undefined,items:jsonValue(row.items_json)};
    let role:string|null=row.client_id?'client':null;
    if(row.staff_id){const [staff]=await this.dataSource.query("SELECT role FROM users WHERE id=? AND active=1 AND role IN ('serveur','gerant')",[row.staff_id]);if(!staff)throw new ForbiddenException('Compte indisponible');role=staff.role;}
    try{await this.createInternal(dto,row.client_id??row.staff_id,role,{id,managerId:row.decided_by!,row,code});}
    catch(e){const current=await this.approvalRow(id);if(current?.order_id)return {approval:approvalView(current),replayed:true};if(e instanceof ConflictException||e instanceof BadRequestException||e instanceof NotFoundException)await this.finishApproval(row,'refused',null,'Conditions modifiées. Veuillez soumettre une nouvelle commande.');throw e;}
    const after=(await this.approvalRow(id))!;this.emitApproval(after);if(after.order_id)await this.sockets?.publish('order.created',{id:after.order_id,clientId:after.client_id}).catch(()=>{});return {approval:approvalView(after)};
  }
  async cancelApproval(id:number,userId:number|null,guestId:number|null){const row=await this.approvalRow(id);if(!row||(userId===null?(guestId!==id||row.client_id!==null||row.staff_id!==null):(row.client_id!==userId&&row.staff_id!==userId)))throw new NotFoundException('Demande introuvable');await this.finishApproval(row,'refused',null,'Demande annulée par le client');return {approval:approvalView((await this.approvalRow(id))!)};}
  private async finishApproval(row:ApprovalRow,status:'refused'|'expired',actor:number|null,reason?:string){
    const updated=await this.dataSource.transaction('READ COMMITTED',async m=>{
      await m.query('SELECT id FROM cafe_tables WHERE id=? FOR UPDATE',[row.table_id]);
      const [current]:ApprovalRow[]=await m.query(`SELECT a.*,${approvalDates('a')} FROM order_approvals a WHERE a.id=? FOR UPDATE`,[row.id]);
      if(!current||!['pending','approved'].includes(current.status)||current.order_id)return false;
      if(Number(current.is_expired)===1){status='expired';actor=null;reason=undefined;}
      if(status==='expired'){
        const [table]=await m.query('SELECT status,occupied_since,archived FROM cafe_tables WHERE id=?',[row.table_id]);
        if(Number(current.is_expired)!==1&&table?.status==='occupee'&&!table.archived&&new Date(table.occupied_since).getTime()===new Date(current.occupation_started_at).getTime())return false;
      }
      await m.query('UPDATE order_approvals SET status=?,decided_by=COALESCE(?,decided_by),decided_at=UTC_TIMESTAMP(3),decision_reason=?,code_hash=NULL WHERE id=?',[status,actor,reason?.trim()||null,row.id]);
      await approvalDecisionNotification(m,current,status);return true;
    });if(updated)this.emitApproval(row);
  }
  async expireApprovals(){const rows:ApprovalRow[]=await this.dataSource.query("SELECT a.* FROM order_approvals a LEFT JOIN cafe_tables t ON t.id=a.table_id WHERE (a.status='pending' OR (a.status='approved' AND a.order_id IS NULL)) AND (a.expires_at<=UTC_TIMESTAMP(3) OR t.id IS NULL OR t.archived=1 OR t.status<>'occupee' OR NOT(t.occupied_since <=> a.occupation_started_at)) ORDER BY a.id LIMIT 100");for(const row of rows)await this.finishApproval(row,'expired',null);}

  /** Receipts are positive amounts. Never trust the frontend's expected total. */
  async recordPayment(id: number, recordedBy: number, method: PaymentRecordEntity['method'], requestedAmount?: number, requestKey?: string, tip = 0, transaction?: EntityManager, tpeReference?: string | null, cashReceived?:number) {
    return (transaction ?? this.dataSource).transaction(async (manager) => {
      const order = await manager.findOne(OrderEntity, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!order) throw new NotFoundException(`Commande ${id} introuvable`);
      // La commande est verrouillée avant la recherche : deux requêtes concurrentes
      // avec la même clé ne peuvent pas enregistrer deux paiements.
      if (requestKey) {
        const prior = await manager.findOne(PaymentRecordEntity, { where: { requestKey } });
        if (prior) {
          if (prior.orderId !== id || prior.kind !== 'payment' || prior.method !== method || Number(prior.tip) !== tip || (cashReceived!==undefined&&Number(prior.cashReceived)!==cashReceived) ||
              (requestedAmount !== undefined && Math.round(Number(prior.amount) * 100) !== Math.round(requestedAmount * 100)))
            throw new ConflictException('Cette clé de paiement a été utilisée pour une autre opération');
          const total = Number(order.total);
          const paid = await manager.query(`SELECT COALESCE(SUM(CASE WHEN kind = 'payment' THEN amount ELSE -amount END),0) net FROM payment_records WHERE order_id = ?`, [id]);
          return { orderId: id, status: order.status, paymentStatus: order.paymentStatus, total, amount: Number(prior.amount), remaining: Math.max(0, total - Number(paid[0].net)), receiptId: prior.id, replayed: true };
        }
      }
      if (order.status === 'annulee' || order.paymentStatus === 'rembourse') throw new ConflictException('Commande annulée ou remboursée');
      if (order.paymentStatus === 'paye' || order.status === 'payee') throw new ConflictException('Déjà réglée');
      if (!transaction && (await manager.query("SELECT id FROM tpe_payment_requests WHERE order_id=? AND status='PENDING' LIMIT 1 FOR UPDATE", [id])).length) {
        throw new ConflictException('Confirmez ou annulez d’abord la demande de paiement en attente.');
      }
      const paid = await manager.query('SELECT COALESCE(SUM(amount), 0) AS total FROM payment_records WHERE order_id = ? AND kind = ?', [id, 'payment']);
      const totalCents = Math.round(Number(order.total) * 100);
      const paidCents = Math.round(Number(paid[0].total) * 100);
      const remainingCents = totalCents - paidCents;
      if (remainingCents <= 0) throw new ConflictException('Commande déjà réglée');
      const amountCents = requestedAmount === undefined ? remainingCents : Math.round(requestedAmount * 100);
      if ((requestedAmount!==undefined&&(!Number.isFinite(requestedAmount)||Math.abs(requestedAmount*100-amountCents)>0.000001)) || !Number.isSafeInteger(amountCents) || amountCents < 1 || amountCents > remainingCents) throw new BadRequestException('Montant supérieur au reste à payer ou invalide');
      const tipCents = paymentTipCents(tip, amountCents);
      const tender=cashTender(method,cashReceived,amountCents,tipCents);
      const [actor]=await manager.query('SELECT name FROM users WHERE id=?',[recordedBy]);
      const receipt = await manager.save(PaymentRecordEntity, manager.create(PaymentRecordEntity, {
        ...tender, orderId: order.id, amount: amountCents / 100, tip: tipCents / 100, method, recordedBy, recordedByName:actor?.name??null, kind: 'payment', requestKey: requestKey ?? null, tpeReference: tpeReference ?? null,
      }));
      order.paymentStatus = amountCents === remainingCents ? 'paye' : 'partiel';
      if (order.status === 'servie' && order.paymentStatus === 'paye') order.status = 'payee';
      await manager.save(OrderEntity, order);
      if (order.clientId) await manager.insert(NotificationEntity,{
        eventKey:'receipt.created.'+receipt.id, kind:'receipt_created',title:'Reçu disponible',
        message:'Le reçu de votre commande '+order.reference+' est disponible.',resourceId:order.id,recipientUserId:order.clientId,
      });
      if (order.paymentStatus === 'paye') await this.loyalty.creditForPaidOrder(manager, order);
      if (order.clientId) await manager.save(NotificationEntity, manager.create(NotificationEntity, {
        eventKey: `client.order.payment.${receipt.id}`, kind: 'order_payment', title: 'Paiement enregistré',
        message: `Un règlement de ${(amountCents / 100).toFixed(2)} DT a été enregistré pour ${order.reference}.`,
        resourceId: order.id, recipientUserId: order.clientId, readAt: null,
      }));
      return { orderId: order.id, status: order.status, paymentStatus: order.paymentStatus, total: Number(order.total), amount: receipt.amount, receiptId: receipt.id, remaining: (remainingCents - amountCents) / 100 };
    });
  }

  /** Full cash/on-site refund RECORD after money has actually been returned.
   *  This does not communicate with a bank or card processor. */
  async recordFullRefund(id: number, recordedBy: number) {
    return this.dataSource.transaction(async (manager) => {
      const order = await manager.findOne(OrderEntity, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!order) throw new NotFoundException('Commande introuvable');
      if (order.paymentStatus !== 'paye') throw new ConflictException('Seule une commande entièrement payée peut être remboursée ici');
      const payments = await manager.find(PaymentRecordEntity, { where: { orderId: id } });
      const amountCents = Math.round(payments.filter(p => p.kind === 'payment').reduce((sum, p) => sum + Number(p.amount), 0) * 100);
      if (payments.some(p => p.kind === 'refund')) throw new ConflictException('Remboursement déjà enregistré');
      if (amountCents <= 0) throw new ConflictException('Aucun reçu traçable : une ancienne commande nécessite un rapprochement manuel');
      await this.loyalty.reverseForRefund(manager, order);
      const [actor]=await manager.query('SELECT name FROM users WHERE id=?',[recordedBy]);
      const refund = await manager.save(PaymentRecordEntity, manager.create(PaymentRecordEntity, {
        orderId: id, amount: amountCents / 100, tip: payments.reduce((sum,p)=>sum + Math.round(Number(p.tip)*100),0)/100, method: 'especes', recordedBy, recordedByName:actor?.name??null, kind: 'refund',
      }));
      order.paymentStatus = 'rembourse';
      await manager.save(order);
      if (order.clientId) await manager.save(NotificationEntity, manager.create(NotificationEntity, {
        eventKey: `client.order.refund.${refund.id}`, kind: 'order_refund', title: 'Remboursement enregistré',
        message: `Remboursement de ${(amountCents / 100).toFixed(2)} DT consigné pour ${order.reference}.`,
        resourceId: id, recipientUserId: order.clientId, readAt: null,
      }));
      return { orderId: id, paymentStatus: 'rembourse' as const, refundId: refund.id, amount: amountCents / 100 };
    });
  }

  async updateStatus(id: number, status: OrderStatus) {
    const runner = this.dataSource.createQueryRunner();
    await runner.connect(); await runner.startTransaction();
    try {
      const identity=await runner.manager.findOneBy(OrderEntity,{id});
      if(!identity)throw new NotFoundException(`Commande ${id} introuvable`);
      await runner.manager.query('SELECT id FROM cafe_tables WHERE id=? FOR UPDATE',[identity.tableId]);
      const order = await runner.manager.findOne(OrderEntity, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!order) throw new NotFoundException(`Commande ${id} introuvable`);
      if (!transitions[order.status].includes(status)) throw new ConflictException('Transition de commande invalide');
      if (status === 'annulee' && order.paymentStatus !== 'non_paye') throw new ConflictException('Annulation impossible : un paiement est déjà enregistré');
      if (status === 'annulee' && ['en_attente','acceptee'].includes(order.status)) {
        // Une commande annulée avant toute préparation ne consomme aucun ingrédient.
        // Restaurer uniquement les stocks suivis ; pas de réapprovisionnement si la
        // préparation a déjà commencé ou si le gérant a mis le stock en illimité.
        const lines = await runner.manager.find(OrderItemEntity, { where: { orderId: id } });
        const totals = new Map<string, number>();
        for (const line of lines) totals.set(line.productId, (totals.get(line.productId) ?? 0) + line.quantity);
        for (const productId of [...totals.keys()].sort()) {
          await runner.manager.query('UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ? AND stock_quantity IS NOT NULL', [totals.get(productId), productId]);
        }
      }
      if(status==='servie') { const [clock]=await runner.manager.query('SELECT UTC_TIMESTAMP(3) AS nowUtc'); order.servedAt=clock.nowUtc; }
      order.status = status === 'servie' && order.paymentStatus === 'paye' ? 'payee' : status;
      const saved = await runner.manager.save(order);
      if (order.clientId) await runner.manager.save(NotificationEntity, runner.manager.create(NotificationEntity, {
        eventKey: `client.order.status.${order.id}.${status}`, kind: 'order_status',
        title: status === 'prete' ? 'Votre commande est prête !' : 'Mise à jour de votre commande',
        message: `Commande ${order.reference} : ${status.replace(/_/g, ' ')}.`,
        resourceId: order.id, recipientUserId: order.clientId, readAt: null,
      }));
      if (status === 'prete') await runner.manager.insert(NotificationEntity, {eventKey:`server.order.ready.${order.id}`,kind:'order_ready',title:'Commande prête',message:`Commande ${order.reference} prête à servir.`,resourceId:order.id,recipientUserId:null,recipientRole:'serveur',readAt:null});
      if (status === 'annulee') await runner.manager.save(NotificationEntity, runner.manager.create(NotificationEntity, {
        eventKey: `barista.order.cancelled.${order.id}`, kind: 'order_cancelled',
        title: 'Commande annulée',
        message: `Commande ${order.reference} annulée.`,
        resourceId: order.id, recipientUserId: null, recipientRole: 'barista', readAt: null,
      }));
      // Loyalty credit is handled by recordPayment, never by preparation status.
      await runner.commitTransaction();
      if (status === 'annulee') await this.catalog.invalidate();
      return saved;
    } catch (error) { await runner.rollbackTransaction(); throw error; } finally { await runner.release(); }
  }
}
