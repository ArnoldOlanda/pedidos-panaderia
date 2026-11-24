import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Ingredient } from '../ingredients/ingredient.entity';
import { Product } from '../products/product.entity';
import { Recipe } from '../recipes/recipe.entity';
import { RecipeIngredient } from '../recipes/recipe-ingredient.entity';
import { IngredientAdjustment } from './ingredient-adjustment.entity';
import { IngredientConsumption } from './ingredient-consumption.entity';
import { IngredientPurchase } from './ingredient-purchase.entity';
import { IngredientWaste } from './ingredient-waste.entity';
import { InventoryCount } from './inventory-count.entity';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';

/**
 * The inventory of the ingredients.
 *
 * It imports no other module of the repo on purpose: the repositories and
 * the shared pure functions are enough, and that is what keeps the module
 * graph acyclic (the inventory sits between the production and the
 * ingredients).
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Ingredient,
      IngredientPurchase,
      IngredientConsumption,
      Recipe,
      RecipeIngredient,
      Product,
      IngredientWaste,
      IngredientAdjustment,
      InventoryCount,
    ]),
    AuthModule,
  ],
  providers: [InventoryService],
  controllers: [InventoryController],
  exports: [InventoryService],
})
export class InventoryModule {}
