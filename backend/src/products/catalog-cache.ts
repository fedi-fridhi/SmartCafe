import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { RedisClientType } from 'redis';
import type { Product } from './product.types.js';

@Injectable()
export class CatalogCache implements OnModuleDestroy {
  private client?: RedisClientType;
  private closing = false;
  private readonly generation = 'smartcafe:'+ (process.env.DB_DATABASE ?? 'smartcafe_db')+':catalog:generation';
  constructor() {
    const url = process.env.REDIS_URL;
    if (url) void this.connect(url).catch(()=>{ /* MySQL remains available. */ });
  }
  private async connect(url: string) {
    // Lazily imported so an unconfigured Redis never starts a reconnect loop or timer.
    const { createClient } = await import('redis');
    if (this.closing) return;
    const client = createClient({url, disableOfflineQueue:true, socket:{connectTimeout:1000}});
    client.on('error', () => { /* Reads fall back to MySQL while Redis reconnects. */ });
    this.client = client;
    void client.connect().catch(()=>{});
  }
  async read(load:()=>Promise<Product[]>):Promise<Product[]> {
    if (!this.client?.isReady) return load();
    let key: string;
    try {
      await this.client.set(this.generation, randomUUID(), {NX:true});
      const version = await this.client.get(this.generation);
      key = this.generation+':'+version;
      const cached = await this.client.get(key);
      if (cached) return JSON.parse(cached);
    } catch { return load(); }
    const products = await load();
    const ttl = Number(process.env.CATALOG_CACHE_TTL_SECONDS ?? 60);
    try { await this.client.set(key,JSON.stringify(products),{EX:ttl}); } catch { /* DB result remains usable. */ }
    return products;
  }
  async invalidate() {
    if (this.client?.isReady) {
      try { await this.client.set(this.generation,randomUUID()); } catch { /* Prior generation expires by TTL. */ }
    }
  }
  onModuleDestroy() { this.closing = true; try { this.client?.destroy(); } catch { /* already closed */ } }
}
