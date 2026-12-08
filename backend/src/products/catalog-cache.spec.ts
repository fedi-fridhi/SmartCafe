import { describe, expect, it } from '@jest/globals';
import { CatalogCache } from './catalog-cache.js';
import type { Product } from './product.types.js';

function makeProduct(id: string, name: string): Product {
  return {
    id,
    name,
    description: 'Café de spécialité',
    price: 5.5,
    category: 'cafes',
    image: '/images/espresso.jpg',
    available: true,
    stockQuantity: 10,
  };
}

function makeFakeRedis(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  const ttls = new Map<string, number>();
  return {
    isReady: true,
    isOpen: true,
    store,
    ttls,
    async set(key: string, value: string, opts?: { NX?: boolean; EX?: number }) {
      if (opts?.NX && store.has(key)) return null;
      store.set(key, value);
      if (opts?.EX !== undefined) ttls.set(key, opts.EX);
      return 'OK';
    },
    async get(key: string) {
      return store.get(key) ?? null;
    },
    destroy() {},
  };
}

describe('CatalogCache (Redis cache-aside)', () => {
  it('performs Cache MISS, stores with TTL, then Cache HIT, then invalidates', async () => {
    const cache = new CatalogCache();
    const fakeRedis = makeFakeRedis();
    (cache as any).client = fakeRedis;

    let dbCalls = 0;
    const loader = async () => {
      dbCalls += 1;
      return [makeProduct('p1', `Espresso #${dbCalls}`)];
    };

    // 1. Cache MISS
    const first = await cache.read(loader);
    expect(dbCalls).toBe(1);
    expect(first[0].name).toBe('Espresso #1');
    const cachedKeys = [...fakeRedis.store.keys()].filter((k) => k.includes(':catalog:generation:'));
    expect(cachedKeys).toHaveLength(1);
    expect(fakeRedis.ttls.get(cachedKeys[0])).toBe(60);

    // 2. Cache HIT (loader must NOT be called)
    const second = await cache.read(loader);
    expect(dbCalls).toBe(1);
    expect(second[0].name).toBe('Espresso #1');

    // 3. Invalidation -> new generation key -> Cache MISS
    await cache.invalidate();
    const third = await cache.read(loader);
    expect(dbCalls).toBe(2);
    expect(third[0].name).toBe('Espresso #2');
  });

  it('falls back transparently to MySQL loader when Redis is unavailable or errors', async () => {
    const cache = new CatalogCache();
    (cache as any).client = {
      isReady: false,
      isOpen: false,
      destroy() {},
    };

    let dbCalls = 0;
    const res1 = await cache.read(async () => {
      dbCalls += 1;
      return [makeProduct('p2', 'Latte')];
    });
    expect(dbCalls).toBe(1);
    expect(res1[0].name).toBe('Latte');

    // Simulate Redis throwing mid-request
    (cache as any).client = {
      isReady: true,
      isOpen: true,
      async set() { throw new Error('ECONNREFUSED'); },
      async get() { throw new Error('ECONNREFUSED'); },
      destroy() {},
    };

    const res2 = await cache.read(async () => {
      dbCalls += 1;
      return [makeProduct('p3', 'Mocha')];
    });
    expect(dbCalls).toBe(2);
    expect(res2[0].name).toBe('Mocha');
  });
});
