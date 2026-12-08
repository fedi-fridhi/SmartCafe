import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createGuestCode, normalizeGuestCode } from '../shared/guest-code.js';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { ProductEntity } from '../products/product.entity.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { OrderItemEntity } from './order-item.entity.js';
import { OrderEntity, type OrderStatus } from './order.entity.js';
import { LoyaltyService } from '../loyalty/loyalty.service.js';
import { PaymentRecordEntity } from './payment-record.entity.js';
import { NotificationEntity } from '../notifications/notification.entity.js';
import { CatalogCache } from '../products/catalog-cache.js';
import { drinkOptions, priceWithOption } from './order-options.js';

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
export class OrdersService {
  constructor(
    @InjectRepository(OrderEntity) private readonly orders: Repository<OrderEntity>,
    @InjectRepository(OrderItemEntity) private readonly items: Repository<OrderItemEntity>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly loyalty: LoyaltyService,
    private readonly catalog: CatalogCache = new CatalogCache(),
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
    const rows = await this.orders.find({where:{status:In(['en_attente','acceptee','en_preparation','prete'])},order:{createdAt:'ASC'}});
    const items = rows.length ? await this.items.findBy({orderId:In(rows.map(o=>o.id))}) : [];
    return rows.map(o=>({id:o.id,reference:o.reference,tableId:o.tableId,status:o.status,createdAt:o.createdAt,items:items.filter(i=>i.orderId===o.id).map(i=>({productName:i.productName,quantity:i.quantity,productId:i.productId}))}));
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
        productId: line.productId, productName: line.productName, unitPrice: Number(line.unitPrice), quantity: line.quantity, lineTotal: Number(line.lineTotal),
      })),
    }));
  }

  async findAll() {
    const orders = await this.orders.find({ order: { createdAt: 'DESC' } });
    const orderIds = orders.map((order) => order.id);
    const [lines, paymentMap] = await Promise.all([
      orderIds.length ? this.items.findBy({ orderId: In(orderIds) }) : Promise.resolve([] as OrderItemEntity[]),
      this.paymentTotals(orderIds),
    ]);
    return this.decorateOrders(orders, lines, paymentMap);
  }

  /** Suivi visiteur par nom complet + code privé, sans référence à saisir.
   * Le code est généré cryptographiquement, haché et jamais stocké en clair.
   * Les anciens codes hexadécimaux restent acceptés. */
  async trackGuestOrder(guestName: string, trackingToken: string) {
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
    const lines = await this.items.findBy({ orderId: order.id });
    return {
      reference: order.reference, guestName: order.guestName, status: order.status, paymentStatus: order.paymentStatus,
      total: Number(order.total), createdAt: order.createdAt,
      items: lines.map(line => ({ productName: line.productName, quantity: line.quantity, unitPrice: Number(line.unitPrice) })),
    };
  }

  /** Justificatif de caisse basé sur les paiements enregistrés, pas sur une transaction bancaire. */
  async getReceipt(id: number, userId: number, role: string) {
    const order = await this.orders.findOneBy({ id });
    if (!order || (role === 'client' && order.clientId !== userId)) throw new NotFoundException('Justificatif introuvable');
    const [payments, lines, table] = await Promise.all([
      this.dataSource.getRepository(PaymentRecordEntity).find({ where: { orderId: id }, order: { createdAt: 'ASC' } }),
      this.items.findBy({ orderId: id }),
      this.dataSource.query('SELECT table_number FROM cafe_tables WHERE id=?',[order.tableId]),
    ]);
    const net = payments.reduce((sum, payment) => sum + (payment.kind === 'refund' ? -1 : 1) * Math.round(Number(payment.amount) * 100), 0);
    return {
      reference: order.reference, tableNumber: Number(table[0].table_number), createdAt: order.createdAt, status: order.status,
      paymentStatus: order.paymentStatus, total: Number(order.total),
      paidAmount: net / 100, remaining: Math.max(0, Math.round(Number(order.total) * 100) - net) / 100,
      items: lines.map(item => ({ name: item.productName, quantity: item.quantity, unitPrice: Number(item.unitPrice), total: Number(item.lineTotal) })),
      payments: payments.map(payment => ({ id: payment.id, kind: payment.kind, tip: Number(payment.tip), amount: Number(payment.amount), method: payment.method, tpeReference: payment.tpeReference ?? null, createdAt: payment.createdAt })),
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
    return this.decorateOrders(orders, lines, paymentMap);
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
    if (!dto.items.length) throw new BadRequestException('La commande doit contenir un produit');
    const runner = this.dataSource.createQueryRunner();
    await runner.connect(); await runner.startTransaction();
    try {
      const tables = await runner.manager.query('SELECT * FROM cafe_tables WHERE id = ? FOR UPDATE', [dto.tableId]);
      if (!tables[0] || tables[0].archived) throw new NotFoundException('Table introuvable');
      if (tables[0].status === 'indisponible' || tables[0].status === 'en_nettoyage') throw new ConflictException('Table indisponible pour une commande');
      if (tables[0].cleanliness !== 'propre') throw new ConflictException('Table non nettoyée');
      const quantities = new Map<string, number>();
      for (const item of dto.items) quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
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
      const guestToken = role === null ? createGuestCode() : null;
      const order = await runner.manager.save(OrderEntity, runner.manager.create(OrderEntity, { reference: `CMD-${randomBytes(5).toString('hex').toUpperCase()}`, tableId: dto.tableId, serverId: role === 'serveur' ? userId : null, clientId: role === 'client' ? userId : null, guestName: role === null ? (dto.guestName ?? null) : null, guestTrackingHash: guestToken ? createHash('sha256').update(guestToken).digest('hex') : null, status: 'en_attente', paymentStatus: 'non_paye', total: 0 }));
      const productMap = new Map(products.map((product) => [product.id, product]));
      const lines = dto.items.map((item) => {
        const product = productMap.get(item.productId);
        if (!product) throw new NotFoundException(`Produit ${item.productId} introuvable`);
        const extra = drinkOptions[item.option ?? 'standard'];
        if (item.option && item.option !== 'standard' && product.category === 'patisseries')
          throw new BadRequestException('Options de boisson non disponibles pour les pâtisseries');
        const unitPrice = priceWithOption(Number(product.price), item.option ?? 'standard');
        const label = extra.label ? `${product.name} · ${extra.label}` : product.name;
        if (label.length > 100) throw new BadRequestException('Nom du produit trop long avec son option');
        return runner.manager.create(OrderItemEntity, { orderId: order.id, productId: product.id, productName: label, unitPrice, unitCost: product.costPrice === null || product.costPrice === undefined ? null : Number(product.costPrice), quantity: item.quantity, lineTotal: Math.round(unitPrice * item.quantity * 100) / 100 });
      });
      await runner.manager.save(OrderItemEntity, lines);
      await this.decrementStocks(runner.manager, products, quantities);
      order.total = lines.reduce((sum, line) => sum + Number(line.lineTotal), 0);
      await runner.manager.save(OrderEntity, order);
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
      await runner.manager.query("UPDATE cafe_tables SET status='occupee', occupied_since=COALESCE(occupied_since, UTC_TIMESTAMP(3)) WHERE id=?", [dto.tableId]);
      await runner.commitTransaction();
      await this.catalog.invalidate();
      return { id: order.id, reference: order.reference, guestName: order.guestName, tableId: order.tableId, clientId: order.clientId, status: order.status, paymentStatus: order.paymentStatus, createdAt: order.createdAt, total: Number(order.total), items: lines, ...(guestToken ? { trackingToken: guestToken } : {}) };
    } catch (error) { await runner.rollbackTransaction(); throw error; } finally { await runner.release(); }
  }

  /** Receipts are positive amounts. Never trust the frontend's expected total. */
  async recordPayment(id: number, recordedBy: number, method: PaymentRecordEntity['method'], requestedAmount?: number, requestKey?: string, tip = 0, transaction?: EntityManager, tpeReference?: string | null) {
    return (transaction ?? this.dataSource).transaction(async (manager) => {
      const order = await manager.findOne(OrderEntity, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!order) throw new NotFoundException(`Commande ${id} introuvable`);
      // La commande est verrouillée avant la recherche : deux requêtes concurrentes
      // avec la même clé ne peuvent pas enregistrer deux paiements.
      if (requestKey) {
        const prior = await manager.findOne(PaymentRecordEntity, { where: { requestKey } });
        if (prior) {
          if (prior.orderId !== id || prior.kind !== 'payment' || prior.method !== method || Number(prior.tip) !== tip ||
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
      if (!Number.isSafeInteger(amountCents) || amountCents < 1 || amountCents > remainingCents) throw new BadRequestException('Montant supérieur au reste à payer ou invalide');
      const receipt = await manager.save(PaymentRecordEntity, manager.create(PaymentRecordEntity, {
        orderId: order.id, amount: amountCents / 100, tip, method, recordedBy, kind: 'payment', requestKey: requestKey ?? null, tpeReference: tpeReference ?? null,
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
      const refund = await manager.save(PaymentRecordEntity, manager.create(PaymentRecordEntity, {
        orderId: id, amount: amountCents / 100, tip: payments.reduce((sum,p)=>sum + Math.round(Number(p.tip)*100),0)/100, method: 'especes', recordedBy, kind: 'refund',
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
      order.status = status === 'servie' && order.paymentStatus === 'paye' ? 'payee' : status;
      const saved = await runner.manager.save(order);
      if (order.clientId) await runner.manager.save(NotificationEntity, runner.manager.create(NotificationEntity, {
        eventKey: `client.order.status.${order.id}.${status}`, kind: 'order_status',
        title: status === 'prete' ? 'Votre commande est prête !' : 'Mise à jour de votre commande',
        message: `Commande ${order.reference} : ${status.replace(/_/g, ' ')}.`,
        resourceId: order.id, recipientUserId: order.clientId, readAt: null,
      }));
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
