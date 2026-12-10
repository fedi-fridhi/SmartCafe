import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'node:crypto';
import { Repository } from 'typeorm';
import { ProductEntity } from './product.entity.js';
import type { Product } from './product.types.js';
import type { CreateProductDto } from './dto/create-product.dto.js';
import type { UpdateProductDto } from './dto/update-product.dto.js';
import { CatalogCache } from './catalog-cache.js';

function imageUrl(filename: string | null | undefined): string {
  if (!filename || typeof filename !== "string") return "";
  if (filename.startsWith('s3/')) return `/api/product-media/${encodeURIComponent(filename.slice(3))}`;
  if (filename.startsWith('/')) return filename;
  if (/^https?:\/\//i.test(filename)) return filename;
  const base = (process.env.PUBLIC_BASE_URL ?? 'http://localhost:3000').replace(
    /\/$/,
    '',
  );
  return `${base}/images/${filename.replace(/^\/?images\//, '')}`;
}

/** Map a database row to the JSON shape expected by the frontend. */
function toProduct(entity: ProductEntity, includeCost = false): Product {
  return {
    id: entity.id,
    name: entity.name,
    description: entity.description,
    price: Number(entity.price),
    ...(includeCost ? { costPrice: entity.costPrice === null || entity.costPrice === undefined ? null : Number(entity.costPrice) } : {}),
    category: entity.category,
    image: imageUrl(entity.image),
    bestseller: entity.bestseller || undefined,
    available: entity.available && (entity.stockQuantity === null || entity.stockQuantity > 0),
    stockQuantity: entity.stockQuantity,
  };
}

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(ProductEntity)
    private readonly repo: Repository<ProductEntity>,
    private readonly cache: CatalogCache = new CatalogCache(),
  ) {}

  async findAll(includeCost = false): Promise<Product[]> {
    if (includeCost) return (await this.repo.find({ where: { archived: false } })).map(entity => toProduct(entity, true));
    return this.cache.read(async () => (await this.repo.find({ where: { archived: false } })).map(entity => toProduct(entity)));
  }

  async findOne(id: string): Promise<Product> {
    const entity = await this.repo.findOneBy({ id });
    if (!entity || entity.archived) {
      throw new NotFoundException(`Produit ${id} introuvable`);
    }
    return toProduct(entity);
  }

  async create(dto: CreateProductDto): Promise<Product> {
    const id = `p${randomBytes(4).toString('hex')}`;
    const saved = await this.repo.save(this.repo.create({
      ...dto,
      costPrice: dto.costPrice ?? null,
      bestseller: dto.bestseller ?? false,
      available: dto.available ?? true,
      id,
    }));
    await this.cache.invalidate();
    return toProduct(saved, true);
  }

  async update(id: string, dto: UpdateProductDto): Promise<Product> {
    const entity = await this.repo.findOneBy({ id });
    if (!entity || entity.archived) throw new NotFoundException(`Produit ${id} introuvable`);
    Object.assign(entity, dto);
    const saved = await this.repo.save(entity);
    await this.cache.invalidate();
    return toProduct(saved, true);
  }

  async remove(id: string): Promise<{ ok: true }> {
    const entity = await this.repo.findOneBy({ id });
    if (!entity || entity.archived) throw new NotFoundException(`Produit ${id} introuvable`);
    // Archive rather than destroying foreign-key references and historical receipts.
    // The archived product is excluded from the catalog and cannot be ordered again.
    await this.repo.update({ id }, { archived: true, available: false });
    await this.cache.invalidate();
    return { ok: true };
  }

  async deactivate(id: string): Promise<{ ok: true }> {
    const entity = await this.repo.findOneBy({ id });
    if (!entity) throw new NotFoundException(`Produit ${id} introuvable`);
    entity.available = false;
    await this.repo.save(entity);
    await this.cache.invalidate();
    return { ok: true };
  }
}
