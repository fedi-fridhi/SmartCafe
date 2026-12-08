import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { UserEntity } from '../users/user.entity.js';
import { OrderEntity } from '../orders/order.entity.js';
import { LoyaltyAccountEntity } from './loyalty-account.entity.js';
import { LoyaltyRewardEntity } from './loyalty-reward.entity.js';
import { LoyaltySettingEntity } from './loyalty-setting.entity.js';
import { LoyaltyTransactionEntity } from './loyalty-transaction.entity.js';
import { CreateRewardDto } from './dto/create-reward.dto.js';
import { UpdateLoyaltySettingDto } from './dto/update-loyalty-setting.dto.js';
import { UpdateRewardDto } from './dto/update-reward.dto.js';

@Injectable()
export class LoyaltyService {
  constructor(
    @InjectRepository(LoyaltyAccountEntity) private readonly accounts: Repository<LoyaltyAccountEntity>,
    @InjectRepository(LoyaltyTransactionEntity) private readonly transactions: Repository<LoyaltyTransactionEntity>,
    @InjectRepository(LoyaltyRewardEntity) private readonly rewards: Repository<LoyaltyRewardEntity>,
    @InjectRepository(LoyaltySettingEntity) private readonly settings: Repository<LoyaltySettingEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async getClientSummary(clientId: number) {
    const account = await this.ensureAccount(this.accounts, clientId);
    return {
      points: account.balance,
      rewards: await this.rewards.find({ where: { active: true }, order: { pointsCost: 'ASC' } }),
      transactions: await this.transactions.find({ where: { clientId }, order: { createdAt: 'DESC' } }),
    };
  }

  /** Attribution manuelle réservée au gérant. Le numéro de demande évite un doublon en cas de nouvel envoi. */
  async awardManualPoints(email: string, points: number, requestKey: string) {
    return this.dataSource.transaction(async manager => {
      const client = await manager.getRepository(UserEntity).findOne({
        where: { email: email.trim().toLowerCase(), active: true, role: 'client' },
        lock: { mode: 'pessimistic_write' },
      });
      if (!client) throw new NotFoundException('Aucun client actif ne correspond à cet e-mail');
      let account = await manager.getRepository(LoyaltyAccountEntity).findOne({
        where: { clientId: client.id }, lock: { mode: 'pessimistic_write' },
      });
      if (!account) {
        account = await manager.getRepository(LoyaltyAccountEntity).save(
          manager.getRepository(LoyaltyAccountEntity).create({ clientId: client.id, balance: 0 }),
        );
      }
      const reason = `Bonus gérant ${requestKey}`;
      const prior = await manager.getRepository(LoyaltyTransactionEntity).findOne({ where: { clientId: client.id, reason } });
      if (prior) return { clientId: client.id, clientName: client.name, points: account.balance, alreadyProcessed: true };
      await manager.getRepository(LoyaltyAccountEntity).increment({ clientId: client.id }, 'balance', points);
      await manager.getRepository(LoyaltyTransactionEntity).save(
        manager.getRepository(LoyaltyTransactionEntity).create({ clientId: client.id, pointsDelta: points, reason, orderId: null }),
      );
      const updated = await manager.getRepository(LoyaltyAccountEntity).findOneByOrFail({ clientId: client.id });
      return { clientId: client.id, clientName: client.name, points: updated.balance, alreadyProcessed: false };
    });
  }

  /** Consultation réservée au gérant, par e-mail du compte client réellement connecté. */
  async lookupClientPoints(email: string) {
    const client = await this.dataSource.getRepository(UserEntity).findOne({
      where: { email: email.trim().toLowerCase(), role: 'client', active: true },
    });
    if (!client) throw new NotFoundException('Aucun client actif avec cet e-mail');
    const account = await this.accounts.findOneBy({ clientId: client.id });
    return { clientId: client.id, clientName: client.name, email: client.email, points: account?.balance ?? 0 };
  }

  async listRewards() { return this.rewards.find({ order: { pointsCost: 'ASC' } }); }

  async createReward(dto: CreateRewardDto) { return this.rewards.save(this.rewards.create(dto)); }

  async updateReward(id: number, dto: UpdateRewardDto) {
    const reward = await this.rewards.findOneBy({ id });
    if (!reward) throw new NotFoundException(`Récompense ${id} introuvable`);
    Object.assign(reward, dto);
    return this.rewards.save(reward);
  }

  // Soft delete: historical loyalty transactions remain intact.
  async removeReward(id: number) {
    await this.updateReward(id, { active: false });
    return { ok: true as const };
  }
  async deactivateReward(id: number) { return this.updateReward(id, { active: false }); }

  async getSettings() {
    const setting = await this.settings.findOneBy({ id: 1 });
    return setting ?? this.settings.save(this.settings.create({ id: 1, pointsPerDt: 1 }));
  }

  async updateSettings(dto: UpdateLoyaltySettingDto) {
    const setting = await this.getSettings();
    setting.pointsPerDt = dto.pointsPerDt;
    return this.settings.save(setting);
  }

  async redeem(clientId: number, rewardId: number) {
    const runner = this.dataSource.createQueryRunner();
    await runner.connect(); await runner.startTransaction();
    try {
      const reward = await runner.manager.findOne(LoyaltyRewardEntity, { where: { id: rewardId, active: true } });
      if (!reward) throw new NotFoundException(`Récompense ${rewardId} introuvable`);
      const account = await runner.manager.findOne(LoyaltyAccountEntity, { where: { clientId }, lock: { mode: 'pessimistic_write' } });
      if (!account || account.balance < reward.pointsCost) throw new ConflictException('Solde de points insuffisant');
      account.balance -= reward.pointsCost;
      await runner.manager.save(account);
      await runner.manager.save(LoyaltyTransactionEntity, runner.manager.create(LoyaltyTransactionEntity, {
        clientId, pointsDelta: -reward.pointsCost, reason: `Récompense : ${reward.name}`, orderId: null,
      }));
      await runner.commitTransaction();
      return { points: account.balance, reward };
    } catch (error) { await runner.rollbackTransaction(); throw error; } finally { await runner.release(); }
  }

  async creditForPaidOrder(manager: EntityManager, order: OrderEntity) {
    if (!order.clientId) return;
    const existing = await manager.findOne(LoyaltyTransactionEntity, { where: { orderId: order.id } });
    if (existing) return;
    const setting = await manager.findOne(LoyaltySettingEntity, { where: { id: 1 } });
    const points = Math.floor(Number(order.total) * Number(setting?.pointsPerDt ?? 1));
    if (points <= 0) return;
    let account = await manager.findOne(LoyaltyAccountEntity, { where: { clientId: order.clientId }, lock: { mode: 'pessimistic_write' } });
    if (!account) account = await manager.save(LoyaltyAccountEntity, manager.create(LoyaltyAccountEntity, { clientId: order.clientId, balance: 0 }));
    account.balance += points;
    await manager.save(account);
    await manager.save(LoyaltyTransactionEntity, manager.create(LoyaltyTransactionEntity, {
      clientId: order.clientId, pointsDelta: points, reason: `Commande payée ${order.reference}`, orderId: order.id,
    }));
  }

  /** Reverse a loyalty award on a full in-person refund. Reject if points were spent. */
  async reverseForRefund(manager: EntityManager, order: OrderEntity) {
    if (!order.clientId) return;
    const awarded = await manager.findOne(LoyaltyTransactionEntity, { where: { orderId: order.id } });
    if (!awarded || awarded.pointsDelta <= 0) return;
    const account = await manager.findOne(LoyaltyAccountEntity, { where: { clientId: order.clientId }, lock: { mode: 'pessimistic_write' } });
    if (!account || account.balance < awarded.pointsDelta) throw new ConflictException('Remboursement bloqué : les points de cette commande ont déjà été utilisés. Régularisation manuelle requise.');
    account.balance -= awarded.pointsDelta;
    await manager.save(account);
    await manager.save(LoyaltyTransactionEntity, manager.create(LoyaltyTransactionEntity, {
      clientId: order.clientId, pointsDelta: -awarded.pointsDelta,
      reason: `Remboursement commande ${order.reference}`, orderId: null,
    }));
  }

  private async ensureAccount(repo: Repository<LoyaltyAccountEntity>, clientId: number) {
    const existing = await repo.findOneBy({ clientId });
    return existing ?? repo.save(repo.create({ clientId, balance: 0 }));
  }
}
