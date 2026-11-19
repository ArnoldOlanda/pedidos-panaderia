import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { OrderBatchAllocation } from './order-batch-allocation.entity';
import { ProductionBatch } from './production-batch.entity';

/** What a product has right now: units to sell and when they run out. */
export interface StockAvailability {
  /** The units that can still be sold. */
  available: number;
  /** When the units that are available expire, the soonest first. */
  nextExpiry: Date | null;
}

/**
 * The stock of the production.
 *
 * The available units of a batch are the ones that were made and that
 * nobody took: `quantity − (reserved + delivered)`. It is **computed**,
 * never stored: a column that holds the stock is a column that ends up
 * lying, and the catalog would promise units that are not there.
 *
 * A batch that expired does not sell anymore, whatever the numbers say.
 */
@Injectable()
export class StockService {
  constructor(
    @InjectRepository(ProductionBatch)
    private readonly batches: Repository<ProductionBatch>,
    @InjectRepository(OrderBatchAllocation)
    private readonly allocations: Repository<OrderBatchAllocation>,
  ) {}

  /**
   * What is available of each product, and when it expires.
   *
   * The products without stock control are not asked about: their
   * availability is `null`, which means "not controlled", not "none".
   */
  async availabilityFor(
    productIds: string[],
  ): Promise<Map<string, StockAvailability>> {
    const availability = new Map<string, StockAvailability>();
    if (productIds.length === 0) return availability;

    const batches = await this.batches.find({
      where: { productId: In(productIds) },
    });
    const taken = await this.takenByBatch(batches.map((b) => b.id));

    const now = Date.now();
    for (const productId of productIds) {
      let available = 0;
      let nextExpiry: Date | null = null;
      for (const batch of batches) {
        if (batch.productId !== productId) continue;
        // An expired batch is not stock: it is about to be thrown away.
        if (batch.expiresAt.getTime() <= now) continue;
        const free = batch.quantity - (taken.get(batch.id) ?? 0);
        if (free <= 0) continue;
        available += free;
        if (!nextExpiry || batch.expiresAt.getTime() < nextExpiry.getTime()) {
          nextExpiry = batch.expiresAt;
        }
      }
      availability.set(productId, { available, nextExpiry });
    }
    return availability;
  }

  /**
   * Reserves the units of an order.
   *
   * The units come from the batch that **expires first**: what is about to
   * be thrown away goes out the door first. The reservation is all or
   * nothing: if the stock is not enough, the order is rejected and not a
   * single unit is taken.
   *
   * The caller opens the transaction and passes its manager: the order and
   * its reservation are written together or not at all.
   */
  async reserve(
    manager: EntityManager,
    orderId: string,
    productId: string,
    quantity: number,
  ): Promise<void> {
    const batches = await manager.find(ProductionBatch, {
      where: { productId },
      order: { expiresAt: 'ASC' },
      // The batches are locked while the units are taken: two buyers
      // asking for the last unit at the same time cannot both get it.
      lock: { mode: 'pessimistic_write' },
    });
    const taken = await this.takenByBatch(
      batches.map((b) => b.id),
      manager,
    );

    const now = Date.now();
    const rows: OrderBatchAllocation[] = [];
    let pending = quantity;
    for (const batch of batches) {
      if (pending <= 0) break;
      if (batch.expiresAt.getTime() <= now) continue;
      const free = batch.quantity - (taken.get(batch.id) ?? 0);
      if (free <= 0) continue;
      const take = Math.min(free, pending);
      rows.push(
        manager.create(OrderBatchAllocation, {
          orderId,
          batchId: batch.id,
          quantity: take,
          delivered: false,
        }),
      );
      pending -= take;
    }

    if (pending > 0) {
      throw new BadRequestException('No hay stock suficiente');
    }
    if (rows.length > 0) {
      await manager.save(OrderBatchAllocation, rows);
    }
  }

  /**
   * Marks the reservations of an order as delivered.
   *
   * The units were sold: it does not change what is available (those units
   * were not available since the order was placed), but the panel tells
   * apart what is reserved from what is already gone.
   */
  async markDelivered(orderId: string): Promise<void> {
    await this.allocations.update({ orderId, delivered: false }, { delivered: true });
  }

  /**
   * The units already taken from each batch.
   *
   * Reserved and delivered count the same for the availability: in both
   * cases the units left the stock.
   */
  private async takenByBatch(
    batchIds: string[],
    manager?: EntityManager,
  ): Promise<Map<string, number>> {
    const taken = new Map<string, number>();
    if (batchIds.length === 0) return taken;
    const allocations = manager
      ? await manager.find(OrderBatchAllocation, {
          where: { batchId: In(batchIds) },
        })
      : await this.allocations.find({ where: { batchId: In(batchIds) } });
    for (const allocation of allocations) {
      taken.set(
        allocation.batchId,
        (taken.get(allocation.batchId) ?? 0) + allocation.quantity,
      );
    }
    return taken;
  }
}
