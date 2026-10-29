import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'node:crypto';
import { DataSource, In, Repository } from 'typeorm';
import { ProductEntity } from '../products/product.entity.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { OrderItemEntity } from './order-item.entity.js';
import { OrderEntity, type OrderStatus } from './order.entity.js';
import { LoyaltyService } from '../loyalty/loyalty.service.js';

const transitions: Record<OrderStatus, OrderStatus[]> = {
  en_attente: ['en_preparation', 'annulee'],
  en_preparation: ['servie', 'annulee'],
  servie: ['payee'],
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
  ) {}

  async findAll() {
    const orders = await this.orders.find({ order: { createdAt: 'DESC' } });
    const lines = orders.length ? await this.items.findBy({ orderId: In(orders.map((o) => o.id)) }) : [];
    return orders.map((order) => ({
      ...order,
      total: Number(order.total),
      items: lines.filter((line) => line.orderId === order.id).map((line) => ({ productId: line.productId, productName: line.productName, unitPrice: Number(line.unitPrice), quantity: line.quantity, lineTotal: Number(line.lineTotal) })),
    }));
  }

  async findForClient(clientId: number) {
    const orders = await this.orders.find({ where: { clientId }, order: { createdAt: 'DESC' } });
    const lines = orders.length ? await this.items.findBy({ orderId: In(orders.map((o) => o.id)) }) : [];
    return orders.map((order) => ({
      ...order,
      total: Number(order.total),
      items: lines.filter((line) => line.orderId === order.id).map((line) => ({ productId: line.productId, productName: line.productName, unitPrice: Number(line.unitPrice), quantity: line.quantity, lineTotal: Number(line.lineTotal) })),
    }));
  }

  async create(dto: CreateOrderDto, serverId: number | null) {
    if (!dto.items.length) throw new BadRequestException('La commande doit contenir un produit');
    const runner = this.dataSource.createQueryRunner();
    await runner.connect(); await runner.startTransaction();
    try {
      const tables = await runner.manager.query('SELECT * FROM cafe_tables WHERE id = ? FOR UPDATE', [dto.tableId]);
      if (!tables[0]) throw new NotFoundException('Table introuvable');
      if (tables[0].status === 'indisponible' || tables[0].status === 'en_nettoyage') throw new ConflictException('Table indisponible pour une commande');
      const ids = dto.items.map((item) => item.productId);
      const products = await runner.manager.findBy(ProductEntity, { id: In(ids) });
      if (products.length !== ids.length || products.some((product) => !product.available)) throw new ConflictException('Produit indisponible');
      const order = await runner.manager.save(OrderEntity, runner.manager.create(OrderEntity, { reference: `CMD-${randomBytes(5).toString('hex').toUpperCase()}`, tableId: dto.tableId, serverId, clientId: null, status: 'en_attente', total: 0 }));
      const productMap = new Map(products.map((product) => [product.id, product]));
      const lines = dto.items.map((item) => {
        const product = productMap.get(item.productId);
        if (!product) throw new NotFoundException(`Produit ${item.productId} introuvable`);
        const unitPrice = Number(product.price);
        return runner.manager.create(OrderItemEntity, { orderId: order.id, productId: product.id, productName: product.name, unitPrice, quantity: item.quantity, lineTotal: unitPrice * item.quantity });
      });
      await runner.manager.save(OrderItemEntity, lines);
      order.total = lines.reduce((sum, line) => sum + Number(line.lineTotal), 0);
      await runner.manager.save(OrderEntity, order);
      await runner.commitTransaction();
      return { ...order, total: Number(order.total), items: lines };
    } catch (error) { await runner.rollbackTransaction(); throw error; } finally { await runner.release(); }
  }

  async updateStatus(id: number, status: OrderStatus) {
    const runner = this.dataSource.createQueryRunner();
    await runner.connect(); await runner.startTransaction();
    try {
      const order = await runner.manager.findOne(OrderEntity, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!order) throw new NotFoundException(`Commande ${id} introuvable`);
      if (!transitions[order.status].includes(status)) throw new ConflictException('Transition de commande invalide');
      order.status = status;
      const saved = await runner.manager.save(order);
      if (status === 'payee') await this.loyalty.creditForPaidOrder(runner.manager, saved);
      await runner.commitTransaction();
      return saved;
    } catch (error) { await runner.rollbackTransaction(); throw error; } finally { await runner.release(); }
  }
}
