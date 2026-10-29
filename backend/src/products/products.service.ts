import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'node:crypto';
import { Repository } from 'typeorm';
import { ProductEntity } from './product.entity.js';
import type { Product } from './product.types.js';
import type { CreateProductDto } from './dto/create-product.dto.js';
import type { UpdateProductDto } from './dto/update-product.dto.js';

function imageUrl(filename: string): string {
  const base = (process.env.PUBLIC_BASE_URL ?? 'http://localhost:3000').replace(
    /\/$/,
    '',
  );
  return `${base}/images/${filename}`;
}

/** Map a database row to the JSON shape expected by the frontend. */
function toProduct(entity: ProductEntity): Product {
  return {
    id: entity.id,
    name: entity.name,
    description: entity.description,
    price: Number(entity.price),
    category: entity.category,
    image: imageUrl(entity.image),
    bestseller: entity.bestseller || undefined,
    available: entity.available,
  };
}

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(ProductEntity)
    private readonly repo: Repository<ProductEntity>,
  ) {}

  async findAll(): Promise<Product[]> {
    const entities = await this.repo.find();
    return entities.map(toProduct);
  }

  async findOne(id: string): Promise<Product> {
    const entity = await this.repo.findOneBy({ id });
    if (!entity) {
      throw new NotFoundException(`Produit ${id} introuvable`);
    }
    return toProduct(entity);
  }

  async create(dto: CreateProductDto): Promise<Product> {
    const id = `p${randomBytes(4).toString('hex')}`;
    const saved = await this.repo.save(this.repo.create({
      ...dto,
      bestseller: dto.bestseller ?? false,
      available: dto.available ?? true,
      id,
    }));
    return toProduct(saved);
  }

  async update(id: string, dto: UpdateProductDto): Promise<Product> {
    const entity = await this.repo.findOneBy({ id });
    if (!entity) throw new NotFoundException(`Produit ${id} introuvable`);
    Object.assign(entity, dto);
    return toProduct(await this.repo.save(entity));
  }

  async deactivate(id: string): Promise<{ ok: true }> {
    const entity = await this.repo.findOneBy({ id });
    if (!entity) throw new NotFoundException(`Produit ${id} introuvable`);
    entity.available = false;
    await this.repo.save(entity);
    return { ok: true };
  }
}
