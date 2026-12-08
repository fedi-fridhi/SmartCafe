import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { NotificationEntity } from './notification.entity.js';

@Injectable()
export class NotificationsService {
  constructor(@InjectRepository(NotificationEntity) private readonly repo: Repository<NotificationEntity>) {}
  // NULL recipient => role-scoped event. Client notifications are never exposed to staff.
  listManager() {
    return this.repo.find({
      where: [
        { recipientUserId: IsNull(), recipientRole: IsNull() },
        { recipientUserId: IsNull(), recipientRole: 'gerant' },
      ],
      order: { createdAt: 'DESC' },
      take: 100,
    });
  }
  listBarista() {
    return this.repo.find({
      where: { recipientUserId: IsNull(), recipientRole: 'barista' },
      order: { createdAt: 'DESC' },
      take: 100,
    });
  }
  listClient(clientId: number) { return this.repo.find({ where: { recipientUserId: clientId }, order: { createdAt: 'DESC' }, take: 100 }); }
  async unreadCount(clientId: number | null, role?: 'gerant' | 'barista') {
    if (clientId !== null) return { count: await this.repo.countBy({ recipientUserId: clientId, readAt: IsNull() }) };
    if (role === 'barista') return { count: await this.repo.countBy({ recipientUserId: IsNull(), recipientRole: 'barista', readAt: IsNull() }) };
    return {
      count: await this.repo.count({
        where: [
          { recipientUserId: IsNull(), recipientRole: IsNull(), readAt: IsNull() },
          { recipientUserId: IsNull(), recipientRole: 'gerant', readAt: IsNull() },
        ],
      }),
    };
  }
  async markAllRead(clientId: number | null, role?: 'gerant' | 'barista') {
    if (clientId !== null) {
      const result = await this.repo.update({ recipientUserId: clientId, readAt: IsNull() }, { readAt: new Date() });
      return { updated: result.affected ?? 0 };
    }
    if (role === 'barista') {
      const result = await this.repo.update({ recipientUserId: IsNull(), recipientRole: 'barista', readAt: IsNull() }, { readAt: new Date() });
      return { updated: result.affected ?? 0 };
    }
    const items = await this.repo.find({
      select: { id: true },
      where: [
        { recipientUserId: IsNull(), recipientRole: IsNull(), readAt: IsNull() },
        { recipientUserId: IsNull(), recipientRole: 'gerant', readAt: IsNull() },
      ],
    });
    if (!items.length) return { updated: 0 };
    const result = await this.repo.update({ id: In(items.map((i) => i.id)) }, { readAt: new Date() });
    return { updated: result.affected ?? 0 };
  }
  async markRead(id: number, clientId: number | null, role?: 'gerant' | 'barista') {
    const where = clientId !== null
      ? { id, recipientUserId: clientId }
      : role === 'barista'
        ? { id, recipientUserId: IsNull(), recipientRole: 'barista' as const }
        : [
            { id, recipientUserId: IsNull(), recipientRole: IsNull() },
            { id, recipientUserId: IsNull(), recipientRole: 'gerant' as const },
          ];
    const item = await this.repo.findOne({ where });
    if (!item) throw new NotFoundException('Notification introuvable');
    if (!item.readAt) { item.readAt = new Date(); await this.repo.save(item); }
    return item;
  }
}
