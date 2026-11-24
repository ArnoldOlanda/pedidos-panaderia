import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { IngredientPurchase } from '../inventory/ingredient-purchase.entity';
import { InventoryModule } from '../inventory/inventory.module';
import { PurchaseOrder } from './purchase-order.entity';
import { PurchasesController } from './purchases.controller';
import { PurchasesService } from './purchases.service';
import { Supplier } from './supplier.entity';
import { SuppliersController } from './suppliers.controller';
import { SuppliersService } from './suppliers.service';

/**
 * The purchases of the business and the catalog of the suppliers.
 *
 * It imports the inventory, and the inventory does not import it: the
 * purchases need the chain that reprices the recipes when the price of an
 * ingredient changes, and the graph of the modules stays acyclic.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([PurchaseOrder, Supplier, IngredientPurchase]),
    AuthModule,
    InventoryModule,
  ],
  controllers: [PurchasesController, SuppliersController],
  providers: [PurchasesService, SuppliersService],
  exports: [PurchasesService, SuppliersService],
})
export class PurchasesModule {}
