import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { Product } from '../products/product.entity';
import { InventoryService } from '../inventory/inventory.service';
import { OrderBatchAllocation } from './order-batch-allocation.entity';
import { ProductionBatchWaste } from './production-batch-waste.entity';
import { OrderItem } from '../orders/order-item.entity';
import {
  ProductionBatch,
  type ProductionBatchState,
} from './production-batch.entity';
import { CreateBatchDto } from './dto/create-batch.dto';

/** The staff of the session: who registers a batch and for which business. */
export interface ProductionStaff {
  id: string;
  businessId: string;
}

/** What the panel sees of the production that was written off. */
export interface BatchWasteView {
  id: string;
  batchId: string;
  productName: string;
  /** How many units were written off. */
  quantity: number;
  reason: string;
  notes: string | null;
  /** What those units really cost (the fifo cost of their ingredients). */
  realCost: number;
  createdById: string;
  createdAt: Date;
}

/** One line of the report of the real cost. */
export interface CostReportRow {
  productId: string;
  productName: string;
  /** How many batches were made. */
  batches: number;
  /** How many units were made. */
  producedUnits: number;
  /** How many units were sold. */
  soldUnits: number;
  /** How many units were written off. */
  wastedUnits: number;
  /** How many units are still to sell. */
  availableUnits: number;
  /** The fifo cost of everything that was made. */
  realCost: number;
  /** What one unit really cost. */
  realCostPerUnit: number;
  /** The fifo cost of what was sold. */
  costOfSoldUnits: number;
  /** The money of what was sold (the price the buyer saw). */
  revenue: number;
  /** The fifo cost of what was thrown away. */
  wasteCost: number;
  /** What really stayed: revenue − costOfSoldUnits − wasteCost. */
  realMargin: number;
}

/** What the panel sees of a batch. */
export interface BatchView {
  id: string;
  productId: string;
  productName: string;
  /** How many units were made. */
  quantity: number;
  producedAt: Date;
  expiresAt: Date;
  /** Units taken by orders that were not delivered yet. */
  reserved: number;
  /** Units that were written off (they expired or they fell). */
  wasted: number;
  /** Units of orders already delivered. */
  delivered: number;
  /** Units that can still be sold. */
  available: number;
  state: ProductionBatchState;
  createdAt: Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The production of the business.
 *
 * A bakery sells what it made, and what it made expires: the batch is the
 * piece of production that the business registers ("twelve cakes, they
 * expire on Friday") and the panel reads.
 */
@Injectable()
export class ProductionService {
  constructor(
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(ProductionBatch)
    private readonly batches: Repository<ProductionBatch>,
    @InjectRepository(OrderBatchAllocation)
    private readonly allocations: Repository<OrderBatchAllocation>,
    @InjectRepository(ProductionBatchWaste)
    private readonly batchWastes: Repository<ProductionBatchWaste>,
    @InjectRepository(OrderItem)
    private readonly orderItems: Repository<OrderItem>,
    private readonly inventory: InventoryService,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Registers a batch of production.
   *
   * The expiration comes from the batch when it is written there, and from
   * the useful life of the recipe when it is not: the baker knows how long
   * a cake lasts, and the recipe writes it down once so the batches do not
   * have to repeat it every day.
   */
  async create(
    dto: CreateBatchDto,
    staff: ProductionStaff,
  ): Promise<ProductionBatch> {
    const product = await this.products.findOne({
      where: { id: dto.productId },
      relations: { recipe: { ingredients: true }, createdBy: true },
    });
    if (!product) {
      throw new NotFoundException('El producto no existe');
    }
    if (product.createdBy?.businessId !== staff.businessId) {
      throw new ForbiddenException('not a member of this business');
    }

    const producedAt = dto.producedAt ?? new Date();
    const expiresAt =
      dto.expiresAt ?? this.expiryFromRecipe(product, producedAt);
    if (!expiresAt) {
      throw new BadRequestException(
        'Indica la fecha de vencimiento o define la vida útil en la receta',
      );
    }

    const batch = this.batches.create({
      businessId: staff.businessId,
      productId: product.id,
      quantity: dto.quantity,
      producedAt,
      expiresAt,
      createdById: staff.id,
    });

    // What the batch takes from the stock: the recipe says what one unit
    // takes, and the batch is how many units were made.
    const requirements = (product.recipe?.ingredients ?? []).map((line) => ({
      ingredientId: line.ingredientId,
      quantity: line.quantityUsed * dto.quantity,
    }));

    // The batch and the ingredients it takes are written together: a batch
    // that cannot be produced does not exist, and a batch that exists has
    // its ingredients taken.
    return this.dataSource.transaction(async (manager) => {
      const saved = await manager.save(ProductionBatch, batch);
      await this.inventory.consume(manager, saved.id, requirements);
      return saved;
    });
  }

  /**
   * The batches of the business, the one that expires first on top.
   *
   * They are listed with the numbers the panel needs: what was made, what
   * is reserved, what was delivered and what is left to sell.
   */
  async list(staff: ProductionStaff, productId?: string): Promise<BatchView[]> {
    const where: Record<string, unknown> = { businessId: staff.businessId };
    if (productId) {
      where.productId = productId;
    }
    const batches = await this.batches.find({
      where,
      relations: { product: true },
      order: { expiresAt: 'ASC' },
    });

    const allocations = batches.length
      ? await this.allocations.find({
          where: { batchId: In(batches.map((b) => b.id)) },
        })
      : [];

    const reserved = new Map<string, number>();
    const delivered = new Map<string, number>();
    for (const allocation of allocations) {
      const target = allocation.delivered ? delivered : reserved;
      target.set(
        allocation.batchId,
        (target.get(allocation.batchId) ?? 0) + allocation.quantity,
      );
    }

    // The units that were written off are not sellable anymore: they left
    // the shelf before the expiration did.
    const wastes = batches.length
      ? await this.batchWastes.find({
          where: { batchId: In(batches.map((b) => b.id)) },
        })
      : [];
    const wasted = new Map<string, number>();
    for (const waste of wastes) {
      wasted.set(
        waste.batchId,
        (wasted.get(waste.batchId) ?? 0) + waste.quantity,
      );
    }

    const now = Date.now();
    return batches.map((batch) => {
      const reservedUnits = reserved.get(batch.id) ?? 0;
      const deliveredUnits = delivered.get(batch.id) ?? 0;
      const wastedUnits = wasted.get(batch.id) ?? 0;
      const expired = batch.expiresAt.getTime() <= now;
      const available = expired
        ? 0
        : Math.max(
            0,
            batch.quantity - reservedUnits - deliveredUnits - wastedUnits,
          );
      const state: ProductionBatchState = expired
        ? 'VENCIDO'
        : available > 0
          ? 'DISPONIBLE'
          : 'AGOTADO';
      return {
        id: batch.id,
        productId: batch.productId,
        productName: batch.product?.name ?? '',
        quantity: batch.quantity,
        producedAt: batch.producedAt,
        expiresAt: batch.expiresAt,
        reserved: reservedUnits,
        delivered: deliveredUnits,
        wasted: wastedUnits,
        available,
        state,
        createdAt: batch.createdAt,
      };
    });
  }

  /**
   * Removes a batch.
   *
   * A batch with reservations does not go away: those units are already
   * promised to an order, and the history of that order has to stay. A
   * batch that was loaded wrong is removed and registered again.
   */
  /**
   * Writes off units of a batch.
   *
   * The units leave the shelf (they cannot be sold anymore) and the loss is
   * put in numbers: what those units really cost, the fifo cost of the
   * ingredients they took. The ingredients do not come back: they were
   * already baked.
   */
  async writeOffBatch(
    id: string,
    dto: { quantity: number; reason: string; notes?: string | null },
    staff: ProductionStaff,
  ): Promise<BatchWasteView> {
    const batch = await this.batches.findOne({
      where: { id },
      relations: { product: true },
    });
    if (!batch) {
      throw new NotFoundException('El lote no existe');
    }
    if (batch.businessId !== staff.businessId) {
      throw new ForbiddenException('not a member of this business');
    }

    const allocations = await this.allocations.find({ where: { batchId: id } });
    const reserved = allocations
      .filter((allocation) => !allocation.delivered)
      .reduce((sum, allocation) => sum + allocation.quantity, 0);
    const delivered = allocations
      .filter((allocation) => allocation.delivered)
      .reduce((sum, allocation) => sum + allocation.quantity, 0);
    const alreadyWasted = (
      await this.batchWastes.find({ where: { batchId: id } })
    ).reduce((sum, waste) => sum + waste.quantity, 0);

    const free = batch.quantity - reserved - delivered - alreadyWasted;
    if (dto.quantity > free) {
      throw new BadRequestException(
        `El lote no tiene ${dto.quantity} unidades libres: quedan ${free}`,
      );
    }

    // What one unit of this batch really cost.
    const costs = await this.inventory.batchRealCosts([id]);
    const batchCost = costs.get(id) ?? 0;
    const costPerUnit = batch.quantity > 0 ? batchCost / batch.quantity : 0;

    const waste = await this.batchWastes.save(
      this.batchWastes.create({
        batchId: id,
        quantity: dto.quantity,
        reason: dto.reason.trim(),
        notes: dto.notes?.trim() || null,
        realCost: dto.quantity * costPerUnit,
        createdById: staff.id,
      }),
    );

    return {
      id: waste.id,
      batchId: id,
      productName: batch.product?.name ?? '',
      quantity: dto.quantity,
      reason: waste.reason,
      notes: waste.notes,
      realCost: waste.realCost,
      createdById: waste.createdById,
      createdAt: waste.createdAt,
    };
  }

  /**
   * What the production really cost.
   *
   * The recipes cost the ingredients at today's price, and that is what the
   * catalog is priced with. This report answers the other question: what did
   * the production really cost, what did it sell for and what was lost. The
   * cost is the fifo one: what was really paid.
   */
  async costReport(staff: ProductionStaff): Promise<CostReportRow[]> {
    const batches = await this.batches.find({
      where: { businessId: staff.businessId },
      relations: { product: true },
      order: { producedAt: 'DESC' },
    });
    if (batches.length === 0) return [];

    const batchIds = batches.map((batch) => batch.id);
    const allocations = await this.allocations.find({
      where: { batchId: In(batchIds) },
    });
    const wastes = await this.batchWastes.find({
      where: { batchId: In(batchIds) },
    });
    const costs = await this.inventory.batchRealCosts(batchIds);

    // The money of what was sold: the price the buyer saw, the snapshot of
    // the order.
    const orderIds = [
      ...new Set(
        allocations
          .filter((allocation) => allocation.delivered)
          .map((allocation) => allocation.orderId),
      ),
    ];
    const orderItems = orderIds.length
      ? await this.orderItems.find({ where: { orderId: In(orderIds) } })
      : [];
    const priceOf = new Map(
      orderItems.map((item) => [
        `${item.orderId}:${item.productId}`,
        item.unitPrice,
      ]),
    );

    const soldByBatch = new Map<string, number>();
    const reservedByBatch = new Map<string, number>();
    const revenueByBatch = new Map<string, number>();
    for (const allocation of allocations) {
      const target = allocation.delivered ? soldByBatch : reservedByBatch;
      target.set(
        allocation.batchId,
        (target.get(allocation.batchId) ?? 0) + allocation.quantity,
      );
      if (allocation.delivered) {
        const batch = batches.find((row) => row.id === allocation.batchId);
        const price = batch
          ? (priceOf.get(`${allocation.orderId}:${batch.productId}`) ?? 0)
          : 0;
        revenueByBatch.set(
          allocation.batchId,
          (revenueByBatch.get(allocation.batchId) ?? 0) +
            allocation.quantity * price,
        );
      }
    }

    const wastedByBatch = new Map<string, number>();
    for (const waste of wastes) {
      wastedByBatch.set(
        waste.batchId,
        (wastedByBatch.get(waste.batchId) ?? 0) + waste.quantity,
      );
    }

    const rows = new Map<string, CostReportRow>();
    for (const batch of batches) {
      const row =
        rows.get(batch.productId) ??
        ({
          productId: batch.productId,
          productName: batch.product?.name ?? '',
          batches: 0,
          producedUnits: 0,
          soldUnits: 0,
          wastedUnits: 0,
          availableUnits: 0,
          realCost: 0,
          realCostPerUnit: 0,
          costOfSoldUnits: 0,
          revenue: 0,
          wasteCost: 0,
          realMargin: 0,
        } satisfies CostReportRow);

      const batchCost = costs.get(batch.id) ?? 0;
      const costPerUnit = batch.quantity > 0 ? batchCost / batch.quantity : 0;
      const soldUnits = soldByBatch.get(batch.id) ?? 0;
      const reservedUnits = reservedByBatch.get(batch.id) ?? 0;
      const wastedUnits = wastedByBatch.get(batch.id) ?? 0;

      row.batches += 1;
      row.producedUnits += batch.quantity;
      row.soldUnits += soldUnits;
      row.wastedUnits += wastedUnits;
      row.availableUnits +=
        batch.quantity - soldUnits - reservedUnits - wastedUnits;
      row.realCost += batchCost;
      row.costOfSoldUnits += soldUnits * costPerUnit;
      row.revenue += revenueByBatch.get(batch.id) ?? 0;
      row.wasteCost += wastedUnits * costPerUnit;

      rows.set(batch.productId, row);
    }

    return [...rows.values()]
      .map((row) => ({
        ...row,
        realCostPerUnit:
          row.producedUnits > 0 ? row.realCost / row.producedUnits : 0,
        realMargin: row.revenue - row.costOfSoldUnits - row.wasteCost,
      }))
      .sort((a, b) => b.producedUnits - a.producedUnits);
  }

  async remove(id: string, staff: ProductionStaff): Promise<void> {
    const batch = await this.batches.findOne({ where: { id } });
    if (!batch) {
      throw new NotFoundException('El lote no existe');
    }
    if (batch.businessId !== staff.businessId) {
      throw new ForbiddenException('not a member of this business');
    }
    const reservations = await this.allocations.count({
      where: { batchId: id },
    });
    if (reservations > 0) {
      throw new ConflictException(
        'El lote tiene pedidos reservados: no se puede borrar',
      );
    }
    await this.batches.remove(batch);
  }

  /**
   * The expiration of a batch that does not bring one.
   *
   * It is the useful life of the recipe: the units made today expire that
   * many days later. A recipe without useful life gives no expiration, and
   * the batch has to bring its own.
   */
  private expiryFromRecipe(product: Product, producedAt: Date): Date | null {
    const days = product.recipe?.shelfLifeDays;
    if (!days || days <= 0) return null;
    return new Date(producedAt.getTime() + days * DAY_MS);
  }
}
