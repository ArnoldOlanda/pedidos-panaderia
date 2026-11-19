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
    const expiresAt = dto.expiresAt ?? this.expiryFromRecipe(product, producedAt);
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

    const now = Date.now();
    return batches.map((batch) => {
      const reservedUnits = reserved.get(batch.id) ?? 0;
      const deliveredUnits = delivered.get(batch.id) ?? 0;
      const expired = batch.expiresAt.getTime() <= now;
      const available = expired
        ? 0
        : Math.max(0, batch.quantity - reservedUnits - deliveredUnits);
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
  async remove(id: string, staff: ProductionStaff): Promise<void> {
    const batch = await this.batches.findOne({ where: { id } });
    if (!batch) {
      throw new NotFoundException('El lote no existe');
    }
    if (batch.businessId !== staff.businessId) {
      throw new ForbiddenException('not a member of this business');
    }
    const reservations = await this.allocations.count({ where: { batchId: id } });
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
