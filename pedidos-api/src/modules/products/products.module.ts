import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { ProductCategory } from '../categories/product-category.entity';
import { ProductionModule } from '../production/production.module';
import { Product } from './product.entity';
import { Recipe } from '../recipes/recipe.entity';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Product, Recipe, ProductCategory]),
    AuthModule,
    ProductionModule,
  ],
  controllers: [ProductsController],
  providers: [ProductsService],
  exports: [ProductsService],
})
export class ProductsModule {}