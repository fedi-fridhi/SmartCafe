import { Injectable, Logger, type OnModuleInit, type OnModuleDestroy } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { NotificationEntity } from '../notifications/notification.entity.js';
import { SocketService } from '../live/socket.service.js';
import { consumptionSelect,projectConsumption,type ConsumptionRow } from './consumption-policy.js';
@Injectable()
export class ConsumptionService implements OnModuleInit,OnModuleDestroy {
 private timer?:ReturnType<typeof setInterval>; private run?:Promise<void>; private readonly logger=new Logger(ConsumptionService.name);
 constructor(private db:DataSource,private sockets:SocketService){}
 onModuleInit(){this.timer=setInterval(()=>{if(!this.run)this.run=this.tick().catch(()=>this.logger.warn('Rappels de consommation indisponibles')).finally(()=>{this.run=undefined;});},30000);this.timer.unref();}
 async onModuleDestroy(){if(this.timer)clearInterval(this.timer);await this.run;}
 async list(clientId?:number){const rows:ConsumptionRow[]=await this.db.query(consumptionSelect+(clientId===undefined?'':' AND EXISTS (SELECT 1 FROM orders own WHERE own.client_id=? AND own.table_id=t.id AND own.occupancy_started_at=t.occupied_since AND own.status<>\'annulee\')'),clientId===undefined?[]:[clientId]);return rows.map(r=>projectConsumption(r)).filter(Boolean);}
 async tick(){
  const tables: Array<{id:number}>=await this.db.query("SELECT id FROM cafe_tables WHERE status='occupee' AND archived=0 AND occupied_since IS NOT NULL");
  for(const table of tables){
   const rooms=await this.db.transaction('READ COMMITTED',async m=>{
    // Same table lock as order creation/departure. A served order also locks this table.
    await m.query('SELECT id FROM cafe_tables WHERE id=? FOR UPDATE',[table.id]);
    const rows:ConsumptionRow[]=await m.query(consumptionSelect+' AND t.id=?',[table.id]);const row=rows[0];if(!row)return [];
    const state=projectConsumption(row);if(!state)return [];
    const prefix=`consumption.${table.id}.`;
    const key=prefix+Number(row.occupation)+'.'+Number(row.lastServed)+'.';
    // Mark obsolete reminders as read, retain audit history.
    const obsolete=await m.query("UPDATE notifications SET read_at=COALESCE(read_at,UTC_TIMESTAMP()) WHERE event_key LIKE ? AND event_key NOT LIKE ? AND read_at IS NULL",[prefix+'%',key+'%']);
    if(state.state==='ok'&&!obsolete.affectedRows)return [];
    const orders:Array<{id:number;clientId:number|null}>=await m.query("SELECT o.id,o.client_id AS clientId FROM orders o JOIN cafe_tables t ON t.id=o.table_id WHERE t.id=? AND o.occupancy_started_at=t.occupied_since AND o.status<>'annulee'",[table.id]);
    const clients=[...new Set(orders.map(o=>o.clientId).filter((id):id is number=>id!==null))];
    const recipients=[{role:'serveur' as const,id:null},{role:'gerant' as const,id:null},...clients.map(id=>({role:null,id}))];
    const message=state.state==='expired'?`Table ${row.tableNumber} : nouvelle consommation nécessaire.`:`Table ${row.tableNumber} : nouvelle consommation bientôt nécessaire.`;
    const emitted:string[]=obsolete.affectedRows?recipients.map(r=>r.role?`role:${r.role}`:`user:${r.id}`):[];
    if(state.state!=='ok')for(const r of recipients){const eventKey=key+state.state+'.'+(r.role??`u${r.id}`);const repo=m.getRepository(NotificationEntity);if(await repo.findOneBy({eventKey}))continue;await repo.insert({eventKey,kind:'consumption_'+state.state,title:state.state==='expired'?'Consommation nécessaire':'Rappel de consommation',message,resourceId:table.id,recipientRole:r.role,recipientUserId:r.id,readAt:null});emitted.push(r.role?`role:${r.role}`:`user:${r.id}`);}
    if(emitted.length)emitted.push(...orders.filter(o=>o.clientId===null).map(o=>`guest:order:${o.id}`));
    return emitted;
   });
   this.sockets.notifyRooms(rooms);
  }
 }
}
