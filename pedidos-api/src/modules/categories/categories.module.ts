import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Product } from '../products/product.entity';
import { CategoriesController } from './categories.controller';
import { CategoriesService } from './categories.service';
import { ProductCategory } from './product-category.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([ProductCategory, Product]),
    AuthModule,
  ],
  controllers: [CategoriesController],
  providers: [CategoriesService],
  exports: [CategoriesService],
})
export class CategoriesModule {}
