import { Controller, Get, NotFoundException, Param, Res } from '@nestjs/common';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { Response } from 'express';
import type { Readable } from 'node:stream';

/** Public product images, private S3 storage; this endpoint reads only products/ keys. */
@Controller('product-media')
export class ProductMediaController {
  @Get(':filename')
  async get(@Param('filename') filename: string, @Res() res: Response) {
    if (!/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(filename)) throw new NotFoundException();
    const bucket = process.env.S3_PRODUCT_IMAGES_BUCKET;
    if (!bucket) throw new NotFoundException();
    try {
      const s3 = new S3Client({ region: process.env.AWS_REGION || 'us-east-1' });
      const file = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: `products/${filename}` }));
      res.setHeader('Content-Type', file.ContentType || 'application/octet-stream');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      (file.Body as Readable).pipe(res);
    } catch { throw new NotFoundException('Image indisponible'); }
  }
}
