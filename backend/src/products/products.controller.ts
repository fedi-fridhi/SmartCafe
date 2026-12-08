import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';
import { ProductsService } from './products.service.js';
import type { Product } from './product.types.js';

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  findAll(): Promise<Product[]> {
    return this.productsService.findAll();
  }

  @Get('managed')
  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant')
  findManaged(): Promise<Product[]> {
    return this.productsService.findAll(true);
  }

  /** Protected upload: accepts a real JPG/PNG/WebP file, max 5 MB. */
  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant')
  @Post('upload-image')
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  async uploadImage(@UploadedFile() file: { buffer: Buffer; mimetype: string; size: number } | undefined) {
    if (!file?.buffer || !file.size) throw new BadRequestException('Sélectionnez une image JPG, PNG ou WebP');
    const bytes = file.buffer;
    const jpg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const png = bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const webp = bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
    const ext = jpg && file.mimetype === 'image/jpeg' ? 'jpg' : png && file.mimetype === 'image/png' ? 'png' : webp && file.mimetype === 'image/webp' ? 'webp' : null;
    if (!ext) throw new BadRequestException('Format image non pris en charge (JPG, PNG, WebP uniquement)');
    const filename = `${randomUUID()}.${ext}`;
    // L5: private S3 bucket, using EC2 instance profile credentials. No ACL or public bucket.
    const bucket = process.env.S3_PRODUCT_IMAGES_BUCKET;
    if (bucket) {
      const s3 = new S3Client({ region: process.env.AWS_REGION || 'us-east-1' });
      await s3.send(new PutObjectCommand({ Bucket: bucket, Key: `products/${filename}`, Body: bytes, ContentType: file.mimetype }));
      return { filename: `s3/${filename}`, url: `/api/product-media/${filename}` };
    }
    const folder = join(process.cwd(), 'public', 'images');
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, filename), bytes, { flag: 'wx' });
    const base = (process.env.PUBLIC_BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
    return { filename, url: `${base}/images/${filename}` };
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<Product> {
    return this.productsService.findOne(id);
  }

  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant')
  @Post()
  create(@Body() dto: CreateProductDto): Promise<Product> {
    return this.productsService.create(dto);
  }

  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant')
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateProductDto): Promise<Product> {
    return this.productsService.update(id, dto);
  }

  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant')
  @Delete(':id')
  remove(@Param('id') id: string): Promise<{ ok: true }> {
    return this.productsService.remove(id);
  }

  @UseGuards(JwtCookieGuard, RolesGuard)
  @Roles('gerant')
  @Patch(':id/deactivate')
  deactivate(@Param('id') id: string): Promise<{ ok: true }> {
    return this.productsService.deactivate(id);
  }
}
