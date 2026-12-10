import { describe, expect, it } from '@jest/globals';
import { NotificationsService } from './notifications.service.js';
describe('NotificationsService individual state',()=>{
 it('queries only the recipient and role with individual read/delete state',async()=>{const calls:any[]=[];const svc=new NotificationsService({query:async(sql:string,args:any[])=>{calls.push({sql,args});return sql.includes('COUNT(*)')?[{n:2}]:[];}} as any);expect(await svc.countFor(42,'barista')).toEqual({count:2});expect(calls[0].args).toEqual([42,42,'barista']);expect(calls[0].sql).toContain('s.deleted_at IS NULL');});
 it('writes only per-user state, not the source notification',async()=>{const calls:any[]=[];const svc=new NotificationsService({query:async(sql:string,args:any[])=>{calls.push({sql,args});return {affectedRows:1};}} as any);expect(await svc.changeFor(42,'serveur','delete',3)).toEqual({updated:1});expect(calls[0].args).toEqual([42,42,42,'serveur',3]);expect(calls[0].sql).toContain('INSERT INTO notification_user_state');});
});
