import { Injectable, OnModuleDestroy } from '@nestjs/common';
import type { RedisClientType } from 'redis';
import { checkSharedGuestAttempts } from '../shared/guest-rate-limit.js';
import { hashSecret, limit, rejectRate } from './order-protection.js';

@Injectable()
export class OrderRateLimit implements OnModuleDestroy {
  private client?: RedisClientType;
  private closing=false;
  constructor(){if(process.env.REDIS_URL)void this.connect(process.env.REDIS_URL).catch(()=>{});}
  private async connect(url:string){const {createClient}=await import('redis');if(this.closing)return;const c=createClient({url,disableOfflineQueue:true,socket:{connectTimeout:1000}});c.on('error',()=>{});this.client=c;void c.connect().catch(()=>{});}
  async check(ip:string){
    const max=limit('ORDER_IP_RATE_LIMIT_PER_MINUTE',60,600);
    const key=`smartcafe:${process.env.DB_DATABASE??'smartcafe_db'}:orders:ip:${hashSecret(ip)}`;
    let n:number|undefined;
    if(this.client?.isReady){try{n=Number(await this.client.eval("local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]); end; return n",{keys:[key],arguments:['60000']}));}catch{/* DB enforces critical session limits independently */}}
    if(n!==undefined&&Number.isFinite(n)&&n>max)rejectRate();
    await checkSharedGuestAttempts('order-ip',ip,max,60000);
  }
  onModuleDestroy(){this.closing=true;try{this.client?.destroy();}catch{/* already closed */}}
}
