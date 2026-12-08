import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProductEntity } from './product.entity.js';
import { UserEntity } from '../users/user.entity.js';
import { AuthModule } from '../auth/auth.module.js';
import { ProductMediaController } from './product-media.controller.js';
import { ProductsController } from './products.controller.js';
import { ProductsService } from './products.service.js';
import { CatalogCache } from './catalog-cache.js';

@Module({
  imports: [TypeOrmModule.forFeature([ProductEntity, UserEntity]), AuthModule],
  controllers: [ProductsController, ProductMediaController],
  providers: [ProductsService, CatalogCache],
  exports: [CatalogCache],
})
export class ProductsModule {}
