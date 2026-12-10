import { Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SocketService } from '../live/socket.service.js';
import { NotificationEntity } from './notification.entity.js';

@Injectable()
export class NotificationsService {
  constructor(@InjectRepository(NotificationEntity) private readonly repo: Repository<NotificationEntity>, @Optional() private readonly sockets?:SocketService) {}
  // The actor comes from the guarded request, never from a body/query parameter.
  private audience(role:string){return role==='client'?'n.recipient_user_id=?':role==='gerant'?"(n.recipient_user_id=? OR (n.recipient_user_id IS NULL AND (n.recipient_role IS NULL OR n.recipient_role='gerant')))":"(n.recipient_user_id=? OR (n.recipient_user_id IS NULL AND n.recipient_role=?))";}
  private audienceArgs(id:number,role:string){return role==='client'||role==='gerant'?[id]:[id,role];}
  async listFor(id:number,role:string){return this.repo.query(`SELECT n.id,n.event_key eventKey,n.kind,n.title,n.message,n.resource_id resourceId,n.recipient_user_id recipientUserId,n.recipient_role recipientRole,n.created_at createdAt,COALESCE(s.read_at,IF(n.recipient_user_id IS NOT NULL,n.read_at,NULL)) readAt FROM notifications n LEFT JOIN notification_user_state s ON s.notification_id=n.id AND s.user_id=? WHERE ${this.audience(role)} AND s.deleted_at IS NULL ORDER BY n.created_at DESC,n.id DESC LIMIT 100`,[id,...this.audienceArgs(id,role)]);}
  async countFor(id:number,role:string){const [row]=await this.repo.query(`SELECT COUNT(*) n FROM notifications n LEFT JOIN notification_user_state s ON s.notification_id=n.id AND s.user_id=? WHERE ${this.audience(role)} AND s.deleted_at IS NULL AND COALESCE(s.read_at,IF(n.recipient_user_id IS NOT NULL,n.read_at,NULL)) IS NULL`,[id,...this.audienceArgs(id,role)]);return {count:Number(row.n)};}
  async changeFor(id:number,role:string,action:'read'|'delete'|'delete-read',notificationId?:number){
    const filter=notificationId===undefined?'':' AND n.id=?';
    const read=action==='delete-read'?' AND COALESCE(s.read_at,IF(n.recipient_user_id IS NOT NULL,n.read_at,NULL)) IS NOT NULL':'';
    const args=[id,...this.audienceArgs(id,role),...(notificationId===undefined?[]:[notificationId])];
    // One INSERT ... SELECT statement, with an atomic per-user upsert. No notification or business row deleted.
    const result=await this.repo.query(`INSERT INTO notification_user_state(notification_id,user_id,${action==='read'?'read_at':'deleted_at'}) SELECT n.id,?,UTC_TIMESTAMP(3) FROM notifications n LEFT JOIN notification_user_state s ON s.notification_id=n.id AND s.user_id=? WHERE ${this.audience(role)} AND s.deleted_at IS NULL${filter}${read} ON DUPLICATE KEY UPDATE ${action==='read'?'read_at=COALESCE(notification_user_state.read_at,VALUES(read_at))':'deleted_at=COALESCE(notification_user_state.deleted_at,VALUES(deleted_at))'}`,[id,...args]);
    this.sockets?.notifyRooms([`user:${id}`],'notification.state.updated');
    return {updated:Number(result.affectedRows??0)};
  }
}
