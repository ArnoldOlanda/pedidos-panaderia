import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Between,
  DataSource,
  EntityManager,
  In,
  LessThanOrEqual,
  MoreThanOrEqual,
  Repository,
} from 'typeorm';
import { limaDayEnd, limaDayStart } from '../../common/lima-day';
import { Ingredient } from '../ingredients/ingredient.entity';
import { CreatePurchaseDto } from '../inventory/dto/create-purchase.dto';
import { IngredientPurchase } from '../inventory/ingredient-purchase.entity';
import {
  InventoryService,
  type PurchaseView,
} from '../inventory/inventory.service';
import { User } from '../users/user.entity';
import { CreatePurchaseOrderDto } from './dto/create-purchase-order.dto';
import { PurchasesQueryDto } from './dto/purchases-query.dto';
import { PurchaseOrder } from './purchase-order.entity';
import { purchaseUnits } from './purchase-line';
import { Supplier } from './supplier.entity';
import { SuppliersService } from './suppliers.service';

/**
 * One line of a purchase, as the panel sees it.
 *
 * The line carries the numbers in both units: the stored ones (usage units,
 * the unit of the recipes) and the ones the business thinks in (purchase
 * units), so the panel never has to do the conversion itself.
 */
export interface PurchaseLineView {
  /** The row of the purchase: the line itself. */
  id: string;
  ingredientId: string;
  ingredientName: string;
  /** How much was bought, in usage units. */
  quantity: number;
  /** What one usage unit cost. */
  unitPrice: number;
  /** How much was bought, in the purchase unit of the ingredient. */
  purchaseQuantity: number;
  /** What one purchase unit cost. */
  purchaseUnitPrice: number;
  /** What the line cost: the purchase units times the price of one. */
  lineTotal: number;
}

/**
 * A purchase, as the panel sees it.
 *
 * The total is **derived** from the lines, never stored: a column that holds
 * the total is a column that ends up lying.
 */
export interface PurchaseOrderView {
  id: string;
  /** The day of the purchase. */
  purchasedAt: string;
  supplierId: string | null;
  /** The name of the supplier the day of the purchase: the snapshot. */
  supplierName: string | null;
  notes: string | null;
  lines: PurchaseLineView[];
  /** The sum of the lines. */
  total: number;
  createdById: string;
  createdByName: string;
  createdAt: string;
}

/**
 * The purchases of the business.
 *
 * A purchase is a **document**: a header with N lines of ingredients, the
 * day it happened, who it was bought from and what it cost.
 *
 * Everything is written together or not at all: the header, its lines, the
 * new price of the ingredients and the repricing of the recipes and their
 * products. A purchase that half exists is a purchase that lies.
 *
 * The loose purchase of a single ingredient (the dialog of the row of the
 * ingredient) goes through this same service: there is one path to register
 * a purchase, and it always writes a header.
 */
@Injectable()
export class PurchasesService {
  constructor(
    @InjectRepository(PurchaseOrder)
    private readonly orders: Repository<PurchaseOrder>,
    @InjectRepository(IngredientPurchase)
    private readonly purchases: Repository<IngredientPurchase>,
    private readonly suppliersService: SuppliersService,
    private readonly inventory: InventoryService,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Registers a purchase with its lines.
   */
  async create(
    dto: CreatePurchaseOrderDto,
    createdById: string,
  ): Promise<PurchaseOrderView> {
    const { order, lines, author, ingredients } = await this.register(
      dto,
      createdById,
    );
    return this.toOrderView(order, lines, { author, ingredients });
  }

  /**
   * Registers the purchase of a single ingredient.
   *
   * It is the loose purchase of the row of the ingredient: one line, and a
   * header of its own, because a purchase is always a document.
   */
  async registerPurchase(
    ingredientId: string,
    dto: CreatePurchaseDto,
    createdById: string,
  ): Promise<PurchaseView> {
    const { order, lines, ingredients } = await this.register(
      {
        purchasedAt: dto.purchasedAt,
        supplierName: dto.supplier,
        lines: [
          {
            ingredientId,
            quantity: dto.quantity,
            unitPrice: dto.unitPrice,
          },
        ],
      },
      createdById,
    );

    const line = lines[0];
    const view = this.toLineView(line, ingredients?.get(line.ingredientId));
    return {
      id: view.id,
      ingredientId: view.ingredientId,
      ingredientName: view.ingredientName,
      quantity: view.quantity,
      unitPrice: view.unitPrice,
      purchaseQuantity: view.purchaseQuantity,
      purchaseUnitPrice: view.purchaseUnitPrice,
      purchasedAt: order.purchasedAt,
      supplier: order.supplierName,
      createdById: order.createdById,
      createdAt: order.createdAt,
    };
  }

  /**
   * The purchases of the business, the most recent first.
   *
   * The filters narrow the board: an empty filter is the whole board.
   */
  async list(filters: PurchasesQueryDto = {}): Promise<PurchaseOrderView[]> {
    const where: Record<string, unknown> = {};
    if (filters.supplierId) {
      where.supplierId = filters.supplierId;
    }
    if (filters.from || filters.to) {
      // The bounds are days of the calendar of Lima, the calendar the shop
      // works in.
      const from = filters.from ? limaDayStart(filters.from) : undefined;
      const to = filters.to ? limaDayEnd(filters.to) : undefined;
      if (from && to) {
        where.purchasedAt = Between(from, to);
      } else if (from) {
        where.purchasedAt = MoreThanOrEqual(from);
      } else if (to) {
        where.purchasedAt = LessThanOrEqual(to);
      }
    }

    const orders = await this.orders.find({
      where,
      order: { purchasedAt: 'DESC' },
      relations: { createdBy: true },
    });
    if (orders.length === 0) return [];

    const lines = await this.purchases.find({
      where: { purchaseOrderId: In(orders.map((order) => order.id)) },
      relations: { ingredient: true },
    });

    return orders.map((order) =>
      this.toOrderView(order, this.linesOf(order.id, lines)),
    );
  }

  /**
   * One purchase.
   */
  async findOne(id: string): Promise<PurchaseOrderView> {
    const order = await this.orders.findOne({
      where: { id },
      relations: { createdBy: true },
    });
    if (!order) {
      throw new NotFoundException('La compra no existe');
    }
    const lines = await this.purchases.find({
      where: { purchaseOrderId: id },
      relations: { ingredient: true },
    });
    return this.toOrderView(order, lines);
  }

  /**
   * Writes the purchase: the header, its lines, the new price of the
   * ingredients and the repricing of what uses them.
   *
   * It is one transaction: either the purchase exists with everything it
   * means, or it does not exist at all.
   */
  private async register(
    dto: CreatePurchaseOrderDto,
    createdById: string,
  ): Promise<{
    order: PurchaseOrder;
    lines: IngredientPurchase[];
    author: User | null;
    ingredients: Map<string, Ingredient> | undefined;
  }> {
    this.assertNoRepeatedIngredient(dto.lines);

    return this.dataSource.transaction(async (manager) => {
      const ingredientIds = dto.lines.map((line) => line.ingredientId);
      const ingredients = await manager.find(Ingredient, {
        where: { id: In(ingredientIds) },
      });
      const byId = new Map(ingredients.map((row) => [row.id, row]));

      // An ingredient that does not exist cannot be bought.
      const missing = ingredientIds.find((id) => !byId.has(id));
      if (missing) {
        throw new NotFoundException('El insumo no existe');
      }

      const supplier = await this.resolveSupplier(
        manager,
        dto.supplierId,
        dto.supplierName,
      );

      const purchasedAt = dto.purchasedAt ?? new Date();
      const header = manager.create(PurchaseOrder, {
        purchasedAt,
        supplierId: supplier?.id ?? null,
        // The name of the shop the day of the purchase: the snapshot.
        supplierName: supplier
          ? supplier.name
          : dto.supplierName?.trim() || null,
        notes: dto.notes?.trim() || null,
        createdById,
      });
      const order = await manager.save(PurchaseOrder, header);

      // The lines: the quantity and the price arrive in the purchase unit
      // and are stored in the usage unit, the unit the stock and the
      // recipes speak.
      const rows = dto.lines.map((line) => {
        const ingredient = byId.get(line.ingredientId)!;
        const factor = ingredient.conversionFactor;
        return manager.create(IngredientPurchase, {
          ingredientId: ingredient.id,
          quantity: line.quantity * factor,
          unitPrice: factor > 0 ? line.unitPrice / factor : 0,
          // The purchase is a lot: it all enters the store, and it leaves
          // the oldest lot first (the fifo).
          remainingQuantity: line.quantity * factor,
          purchasedAt,
          supplier: header.supplierName,
          supplierId: supplier?.id ?? null,
          purchaseOrderId: order.id,
          createdById,
        });
      });
      const lines = await manager.save(IngredientPurchase, rows);

      // The price of the ingredient is the last one that was paid.
      for (const line of dto.lines) {
        const ingredient = byId.get(line.ingredientId)!;
        ingredient.purchasePrice = line.unitPrice;
      }
      await manager.save(Ingredient, ingredients);

      // The cost flows: the recipes that use the ingredients, and the
      // products made with those recipes. It is the same chain of the
      // manual correction of a price.
      for (const ingredientId of new Set(ingredientIds)) {
        await this.inventory.repriceRecipesUsing(ingredientId, manager);
      }

      const author = await manager.findOne(User, {
        where: { id: createdById },
      });

      return { order, lines, author, ingredients: byId };
    });
  }

  /**
   * The supplier of the purchase.
   *
   * It can be the one of the catalog (`supplierId`) or a name typed by
   * hand. A name that is in the catalog links the purchase to it; a name
   * that is not stays as the snapshot of the day.
   */
  private async resolveSupplier(
    manager: EntityManager,
    supplierId: string | undefined,
    supplierName: string | undefined,
  ): Promise<Supplier | null> {
    if (supplierId) {
      const [supplier] = await manager.find(Supplier, {
        where: { id: supplierId },
      });
      if (!supplier) {
        throw new NotFoundException('El proveedor no existe');
      }
      return supplier;
    }
    const name = supplierName?.trim();
    if (!name) return null;
    return this.suppliersService.findByName(name);
  }

  /**
   * The same ingredient cannot be bought twice in the same purchase: the
   * two lines would be one line.
   */
  private assertNoRepeatedIngredient(lines: { ingredientId: string }[]): void {
    const seen = new Set<string>();
    for (const line of lines) {
      if (seen.has(line.ingredientId)) {
        throw new BadRequestException(
          'El mismo insumo no puede repetirse en la misma compra',
        );
      }
      seen.add(line.ingredientId);
    }
  }

  /**
   * The lines of a purchase, out of all the lines that were read.
   */
  private linesOf(
    orderId: string,
    lines: IngredientPurchase[],
  ): IngredientPurchase[] {
    return lines.filter((line) => line.purchaseOrderId === orderId);
  }

  /**
   * The purchase as the panel sees it.
   */
  private toOrderView(
    order: PurchaseOrder,
    lines: IngredientPurchase[],
    options: {
      author?: User | null;
      ingredients?: Map<string, Ingredient>;
    } = {},
  ): PurchaseOrderView {
    const lineViews = lines
      .map((line) =>
        this.toLineView(line, options.ingredients?.get(line.ingredientId)),
      )
      // The lines come sorted by the name of the ingredient: the lines of a
      // purchase are written together and have no order of their own, and
      // a list that moves on every read is a list nobody can read.
      .sort((a, b) => a.ingredientName.localeCompare(b.ingredientName));

    return {
      id: order.id,
      purchasedAt: order.purchasedAt.toISOString(),
      supplierId: order.supplierId ?? null,
      supplierName: order.supplierName ?? null,
      notes: order.notes ?? null,
      lines: lineViews,
      // The total is the sum of the lines: it is derived here, not stored,
      // so it cannot drift from what was paid.
      total: lineViews.reduce((sum, line) => sum + line.lineTotal, 0),
      createdById: order.createdById,
      createdByName: options.author?.name ?? order.createdBy?.name ?? '',
      createdAt: order.createdAt.toISOString(),
    };
  }

  /**
   * One line as the panel sees it.
   */
  private toLineView(
    line: IngredientPurchase,
    ingredient?: Ingredient,
  ): PurchaseLineView {
    const row = ingredient ?? line.ingredient;
    const { purchaseQuantity, purchaseUnitPrice } = purchaseUnits({
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      ingredient: row,
    });
    return {
      id: line.id,
      ingredientId: line.ingredientId,
      ingredientName: row?.name ?? '',
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      purchaseQuantity,
      purchaseUnitPrice,
      lineTotal: purchaseQuantity * purchaseUnitPrice,
    };
  }
}
