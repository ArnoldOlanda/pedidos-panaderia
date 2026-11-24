import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { InventoryModule } from '../inventory/inventory.module';
import { Product } from '../products/product.entity';
import { OrderItem } from '../orders/order-item.entity';
import { OrderBatchAllocation } from './order-batch-allocation.entity';
import { ProductionBatch } from './production-batch.entity';
import { ProductionBatchWaste } from './production-batch-waste.entity';
import { ProductionController } from './production.controller';
import { ProductionService } from './production.service';
import { StockService } from './stock.service';

/**
 * The production of the business.
 *
 * The stock service is exported because the catalog and the orders need it:
 * the catalog has to say what is available and the order has to take it.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProductionBatch,
      OrderBatchAllocation,
      ProductionBatchWaste,
      OrderItem,
      Product,
    ]),
    AuthModule,
    InventoryModule,
  ],
  controllers: [ProductionController],
  providers: [ProductionService, StockService],
  exports: [StockService],
})
export class ProductionModule {}
