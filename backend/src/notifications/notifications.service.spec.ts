import { describe, expect, it } from '@jest/globals';
import { NotFoundException } from '@nestjs/common';
import { NotificationsService } from './notifications.service.js';

describe('NotificationsService', () => {
  it('separates manager, barista, and client unread counts', async () => {
    const repo = {
      count: async () => 3,
      countBy: async (where: any) => {
        if (where.recipientUserId === 42) return 2;
        if (where.recipientRole === 'barista') return 4;
        return 0;
      },
    };
    const svc = new NotificationsService(repo as any);
    expect(await svc.unreadCount(null)).toEqual({ count: 3 });
    expect(await svc.unreadCount(null, 'barista')).toEqual({ count: 4 });
    expect(await svc.unreadCount(42)).toEqual({ count: 2 });
  });

  it('marks barista notifications as read without touching manager notifications', async () => {
    const updates: any[] = [];
    const repo = {
      update: async (criteria: any, partial: any) => {
        updates.push({ criteria, partial });
        return { affected: 2 };
      },
      findOne: async () => null,
    };
    const svc = new NotificationsService(repo as any);
    expect(await svc.markAllRead(null, 'barista')).toEqual({ updated: 2 });
    expect(updates[0].criteria.recipientRole).toBe('barista');
    await expect(svc.markRead(999, null, 'barista')).rejects.toThrow(NotFoundException);
  });
});
