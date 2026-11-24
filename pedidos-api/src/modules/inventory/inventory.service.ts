import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, MoreThan, Repository } from 'typeorm';
import { Ingredient, IngredientUnit } from '../ingredients/ingredient.entity';
import { Product } from '../products/product.entity';
import { Recipe } from '../recipes/recipe.entity';
import { RecipeIngredient } from '../recipes/recipe-ingredient.entity';
import { calculateCost, productsToReprice } from '../recipes/costing';
import { IngredientAdjustment } from './ingredient-adjustment.entity';
import { IngredientConsumption } from './ingredient-consumption.entity';
import { IngredientPurchase } from './ingredient-purchase.entity';
import { IngredientWaste } from './ingredient-waste.entity';
import { limaDayEnd, limaDayStart } from '../../common/lima-day';
import { InventoryCount } from './inventory-count.entity';

/**
 * The shape the panel sees of a purchase.
 *
 * The line of a purchase, in both units: the one that was stored (usage
 * units) and the one the business thinks in (purchase units).
 */
export interface PurchaseView {
  id: string;
  ingredientId: string;
  ingredientName: string;
  /** How much was bought, in usage units. */
  quantity: number;
  /** What one usage unit cost. */
  unitPrice: number;
  /** How much was bought, in the purchase unit (what the business bought). */
  purchaseQuantity: number;
  /** What one purchase unit cost (what the business paid). */
  purchaseUnitPrice: number;
  purchasedAt: Date;
  supplier: string | null;
  createdById: string;
  createdAt: Date;
}

/**
 * The shape the panel sees of a purchase.
 *
 * It carries the purchase in both units: the one that was stored (usage
 * units) and the one the business thinks in (purchase units), so the
 * panel never has to do the conversion itself.
 *
 * It is a function of its own because two services need it (the inventory
 * and the purchases) and a shared function does not create a dependency
 * between them.
 */
export function toPurchaseView(
  purchase: IngredientPurchase,
  ingredient: Ingredient,
): PurchaseView {
  const factor = ingredient.conversionFactor || 1;
  return {
    id: purchase.id,
    ingredientId: purchase.ingredientId,
    ingredientName: ingredient.name,
    quantity: purchase.quantity,
    unitPrice: purchase.unitPrice,
    purchaseQuantity: purchase.quantity / factor,
    purchaseUnitPrice: purchase.unitPrice * factor,
    purchasedAt: purchase.purchasedAt,
    supplier: purchase.supplier,
    createdById: purchase.createdById,
    createdAt: purchase.createdAt,
  };
}

/** What a production batch needs from the stock. */
export interface IngredientRequirement {
  ingredientId: string;
  /** How many usage units the batch takes. */
  quantity: number;
}

/** What the panel sees of an ingredient in the inventory. */
export interface InventoryItemView {
  id: string;
  name: string;
  usageUnit: IngredientUnit;
  purchaseUnit: IngredientUnit;
  conversionFactor: number;
  /** The last price paid, per purchase unit (what the business pays). */
  purchasePrice: number;
  /** The stock, in usage units. */
  stock: number;
  /** The stock, in the unit the business buys. */
  stockInPurchaseUnits: number;
  /** The minimum of the owner (zero when it was never set). */
  minStock: number;
  /** What the backend suggests as the minimum. */
  suggestedMinStock: number;
  /** Whether the stock is below the minimum. */
  isBelowMinimum: boolean;
  /** The value of the stock of this ingredient, at the last price paid. */
  unitValue: number;
  /** The value of the stock of this ingredient, at the fifo prices. */
  fifoValue: number;
  /** When the ingredient was bought the last time. */
  lastPurchasedAt: Date | null;
  /** What one purchase unit cost the last time it was bought. */
  lastPurchasePrice: number | null;
}

/** What the panel has to buy, and how much. */
export interface PurchaseSuggestionLine {
  ingredientId: string;
  ingredientName: string;
  purchaseUnit: IngredientUnit;
  /** How much to buy, in the unit the business buys. */
  quantity: number;
  /** What one purchase unit costs (the last price paid). */
  unitPrice: number;
  /** The stock of today, in usage units. */
  currentStock: number;
  /** The minimum of the owner, in usage units. */
  minStock: number;
}

/** The inventory of the whole business. */
export interface InventoryView {
  items: InventoryItemView[];
  /** The value of the stock, at the last price paid. */
  totalValue: number;
  /** The value of the stock, at the fifo prices: what it really cost. */
  totalFifoValue: number;
  /** How many ingredients are below their minimum. */
  lowStockCount: number;
  /** What to buy. */
  purchaseSuggestion: PurchaseSuggestionLine[];
}

/** The kind of movement the ledger can show. */
export type MovementType = 'PURCHASE' | 'CONSUMPTION' | 'WASTE' | 'ADJUSTMENT';

/** One line of the ledger of movements. */
export interface MovementView {
  id: string;
  type: MovementType;
  ingredientId: string;
  ingredientName: string;
  /** With its sign: it enters the store or it leaves it. In usage units. */
  quantity: number;
  /** What one usage unit of it cost. */
  unitCost: number;
  /** The money of the movement. */
  totalCost: number;
  occurredAt: Date;
  /** What it was: "Compra", "Producción", "Merma: roto", "Conteo físico". */
  description: string;
  /** The row that produced it: the purchase, the batch, the waste, the adjustment. */
  referenceId: string | null;
}

/** What the panel sees of a waste. */
export interface WasteView {
  id: string;
  ingredientId: string;
  ingredientName: string;
  /** How much was thrown away, in usage units. */
  quantity: number;
  /** What one usage unit of it really cost. */
  unitCost: number;
  /** The money of the waste. */
  totalCost: number;
  reason: string;
  notes: string | null;
  createdById: string;
  createdAt: Date;
}

/** One line of a count: what was counted and what the system said. */
export interface CountLineView {
  id: string;
  ingredientId: string;
  ingredientName: string;
  /** What the owner counted. */
  countedQuantity: number;
  /** What the system believed. */
  systemQuantity: number;
  /** Counted minus system, with its sign. */
  difference: number;
  /** What one usage unit of the difference cost. */
  unitCost: number;
  /** The money of the difference. */
  totalCost: number;
}

/** A physical count of the store. */
export interface CountView {
  id: string;
  countedAt: Date;
  notes: string | null;
  createdById: string;
  createdAt: Date;
  lines: CountLineView[];
  /** The sum of the differences: what the count moved. */
  totalDifference: number;
}

/** The reason every adjustment of a count carries. */
export const COUNT_REASON = 'Conteo f\u00edsico';

/** The days the suggestion of the minimum looks at. */
const SUGGESTION_DAYS = 30;
/** The days of cover the suggestion of the minimum assumes. */
const SUGGESTION_COVERAGE_DAYS = 7;

/**
 * The inventory of the ingredients.
 *
 * The stock of an ingredient is **what was bought minus what was used**, and
 * it is computed, never stored: a column that holds the stock is a column
 * that ends up lying.
 *
 * The price of an ingredient is the last one that was paid, and it flows:
 * a purchase rewrites it, the recipes that use the ingredient are
 * recalculated, and the products of those recipes are repriced. That chain
 * is what makes the cost of the catalog the cost of today.
 *
 * This service imports no other module of the repo: it uses repositories and
 * the shared pure functions of `recipes/costing.ts`. That is what keeps the
 * module graph acyclic (the inventory sits between the production and the
 * recipes).
 */
@Injectable()
export class InventoryService {
  constructor(
    @InjectRepository(Ingredient)
    private readonly ingredients: Repository<Ingredient>,
    @InjectRepository(IngredientPurchase)
    private readonly purchases: Repository<IngredientPurchase>,
    @InjectRepository(IngredientConsumption)
    private readonly consumptions: Repository<IngredientConsumption>,
    @InjectRepository(Recipe) private readonly recipes: Repository<Recipe>,
    @InjectRepository(RecipeIngredient)
    private readonly recipeIngredients: Repository<RecipeIngredient>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(IngredientWaste)
    private readonly wastes: Repository<IngredientWaste>,
    @InjectRepository(IngredientAdjustment)
    private readonly adjustments: Repository<IngredientAdjustment>,
    @InjectRepository(InventoryCount)
    private readonly counts: Repository<InventoryCount>,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * The purchases of an ingredient, the most recent first.
   */
  async listPurchases(ingredientId: string): Promise<PurchaseView[]> {
    const ingredient = await this.ingredients.findOne({
      where: { id: ingredientId },
    });
    if (!ingredient) {
      throw new NotFoundException('El insumo no existe');
    }
    const rows = await this.purchases.find({
      where: { ingredientId },
      order: { purchasedAt: 'DESC' },
    });
    return rows.map((row) => toPurchaseView(row, ingredient));
  }

  /**
   * The stock of each ingredient.
   *
   * Every ingredient is counted: the stock is what was bought minus what
   * was used, and zero when the ingredient was never bought.
   */
  async stockOf(ingredientIds: string[]): Promise<Map<string, number>> {
    const stock = new Map<string, number>();
    if (ingredientIds.length === 0) return stock;

    const available = await this.availableByIngredient(ingredientIds);
    for (const ingredientId of ingredientIds) {
      stock.set(ingredientId, available.get(ingredientId) ?? 0);
    }
    return stock;
  }

  /**
   * The inventory of the business.
   *
   * It answers the three questions the panel asks: how much of each
   * ingredient is left, how much that is worth, and what has to be bought.
   */
  async overview(): Promise<InventoryView> {
    const ingredients = await this.ingredients.find({ order: { name: 'ASC' } });
    const ids = ingredients.map((ingredient) => ingredient.id);

    const available = await this.availableByIngredient(ids);
    const lastPurchase = await this.lastPurchasesByIngredient(ids);
    const consumed = await this.consumedInLastDays(ids);
    const fifoValues = await this.fifoValueOf(ids);

    const items: InventoryItemView[] = ingredients.map((ingredient) => {
      const stock = available.get(ingredient.id) ?? 0;
      const factor = ingredient.conversionFactor || 1;
      const last = lastPurchase.get(ingredient.id) ?? null;
      return {
        id: ingredient.id,
        name: ingredient.name,
        usageUnit: ingredient.usageUnit,
        purchaseUnit: ingredient.purchaseUnit,
        conversionFactor: ingredient.conversionFactor,
        purchasePrice: ingredient.purchasePrice,
        stock,
        stockInPurchaseUnits: stock / factor,
        minStock: ingredient.minStock ?? 0,
        suggestedMinStock: this.suggestMinStock(
          consumed.get(ingredient.id) ?? 0,
          factor,
        ),
        isBelowMinimum: stock < (ingredient.minStock ?? 0),
        // The price of the ingredient is what one purchase unit costs, so
        // the stock is valued in purchase units.
        unitValue: (stock / factor) * ingredient.purchasePrice,
        fifoValue: fifoValues.get(ingredient.id) ?? 0,
        lastPurchasedAt: last?.purchasedAt ?? null,
        lastPurchasePrice: last ? last.unitPrice * factor : null,
      };
    });

    const purchaseSuggestion = items
      .filter((item) => item.isBelowMinimum)
      .map((item) => {
        const factor = item.conversionFactor || 1;
        // A whole lot of the minimum: enough to cover the minimum twice
        // over, so the next visit to the supplier leaves room.
        const missing = item.minStock * 2 - item.stock;
        return {
          ingredientId: item.id,
          ingredientName: item.name,
          purchaseUnit: item.purchaseUnit,
          quantity: Math.ceil(missing / factor),
          unitPrice: item.purchasePrice,
          currentStock: item.stock,
          minStock: item.minStock,
        };
      });

    return {
      items,
      totalValue: items.reduce((total, item) => total + item.unitValue, 0),
      totalFifoValue: items.reduce((total, item) => total + item.fifoValue, 0),
      lowStockCount: items.filter((item) => item.isBelowMinimum).length,
      purchaseSuggestion,
    };
  }

  /**
   * Sets the minimum of an ingredient.
   *
   * It is the owner's number: the backend suggests one, but this is the
   * one that counts.
   */
  async setMinStock(id: string, minStock: number): Promise<InventoryItemView> {
    const ingredient = await this.ingredients.findOne({ where: { id } });
    if (!ingredient) {
      throw new NotFoundException('El insumo no existe');
    }
    ingredient.minStock = minStock;
    await this.ingredients.save(ingredient);
    const view = await this.overview();
    const item = view.items.find((row) => row.id === id);
    if (!item) {
      throw new NotFoundException('El insumo no existe');
    }
    return item;
  }

  /**
   * Registers the waste of an ingredient.
   *
   * The waste leaves the store the same way a consumption does (the oldest
   * lot first), so it has a real cost: what was thrown away is money that
   * left the business.
   */
  async waste(
    input: {
      ingredientId: string;
      quantity: number;
      reason: string;
      notes?: string | null;
    },
    createdById: string,
  ): Promise<WasteView> {
    const quantity = Number(input.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new BadRequestException(
        'La cantidad debe ser un número mayor que 0',
      );
    }
    const reason = input.reason?.trim();
    if (!reason) {
      throw new BadRequestException('Escribe el motivo de la merma');
    }
    const notes = input.notes?.trim() || null;

    return this.dataSource.transaction(async (manager) => {
      const ingredient = await manager.findOne(Ingredient, {
        where: { id: input.ingredientId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!ingredient) {
        throw new NotFoundException('El insumo no existe');
      }

      const available = await this.availableByIngredient(
        [ingredient.id],
        manager,
      );
      const free = available.get(ingredient.id) ?? 0;
      if (free < quantity) {
        throw new BadRequestException(
          `No hay stock suficiente de ${ingredient.name}: hay ${formatQuantity(free)} ${ingredient.usageUnit}`,
        );
      }

      const { unitCost, totalCost } = await this.takeFromLots(
        manager,
        ingredient,
        quantity,
      );
      const waste = await manager.save(
        IngredientWaste,
        manager.create(IngredientWaste, {
          ingredientId: ingredient.id,
          quantity,
          unitCost,
          reason,
          notes,
          createdById,
        }),
      );

      return {
        id: waste.id,
        ingredientId: ingredient.id,
        ingredientName: ingredient.name,
        quantity,
        unitCost,
        totalCost,
        reason,
        notes,
        createdById,
        createdAt: waste.createdAt,
      };
    });
  }

  /**
   * Registers a physical count of the store.
   *
   * The owner counts what is in the shelves and the system compares it with
   * what it believed. Every difference becomes an adjustment: the stock is
   * corrected and the difference is written down, so the count is a movement
   * of the ledger and not a number that appears from nowhere.
   */
  async count(
    input: {
      countedAt?: string | null;
      notes?: string | null;
      lines: { ingredientId: string; countedQuantity: number }[];
    },
    createdById: string,
  ): Promise<CountView> {
    if (!input.lines || input.lines.length === 0) {
      throw new BadRequestException('Cuenta al menos un insumo');
    }
    const seen = new Set<string>();
    for (const line of input.lines) {
      if (seen.has(line.ingredientId)) {
        throw new BadRequestException(
          'No repitas el mismo insumo en el mismo conteo',
        );
      }
      seen.add(line.ingredientId);
      const counted = Number(line.countedQuantity);
      if (!Number.isFinite(counted) || counted < 0) {
        throw new BadRequestException(
          'La cantidad contada debe ser un número igual o mayor que 0',
        );
      }
    }
    const notes = input.notes?.trim() || null;

    return this.dataSource.transaction(async (manager) => {
      const countedAt = input.countedAt
        ? new Date(input.countedAt)
        : new Date();
      const count = await manager.save(
        InventoryCount,
        manager.create(InventoryCount, {
          countedAt,
          notes,
          createdById,
        }),
      );

      const lines: CountLineView[] = [];
      for (const line of input.lines) {
        const ingredient = await manager.findOne(Ingredient, {
          where: { id: line.ingredientId },
        });
        if (!ingredient) {
          throw new NotFoundException('El insumo no existe');
        }

        const available = await this.availableByIngredient(
          [ingredient.id],
          manager,
        );
        const systemQuantity = available.get(ingredient.id) ?? 0;
        const difference = Number(line.countedQuantity) - systemQuantity;

        let unitCost = 0;
        let totalCost = 0;
        if (difference < 0) {
          // The system had more than the count: the difference leaves the
          // store like a consumption (the oldest lot first).
          const taken = await this.takeFromLots(
            manager,
            ingredient,
            Math.abs(difference),
          );
          unitCost = taken.unitCost;
          totalCost = taken.totalCost;
        } else if (difference > 0) {
          // The count found more than the system knew. It is valued at the
          // price of today and it is the last thing that leaves the store.
          const factor = ingredient.conversionFactor || 1;
          unitCost = ingredient.purchasePrice / factor;
          totalCost = difference * unitCost;
        }

        const adjustment = await manager.save(
          IngredientAdjustment,
          manager.create(IngredientAdjustment, {
            ingredientId: ingredient.id,
            countId: count.id,
            countedQuantity: Number(line.countedQuantity),
            systemQuantity,
            difference,
            unitCost,
            totalCost,
            reason: COUNT_REASON,
            notes,
            createdById,
          }),
        );

        lines.push({
          id: adjustment.id,
          ingredientId: ingredient.id,
          ingredientName: ingredient.name,
          countedQuantity: Number(line.countedQuantity),
          systemQuantity,
          difference,
          unitCost,
          totalCost,
        });
      }

      return {
        id: count.id,
        countedAt: count.countedAt,
        notes: count.notes,
        createdById,
        createdAt: count.createdAt,
        lines,
        totalDifference: lines.reduce((sum, line) => sum + line.difference, 0),
      };
    });
  }

  /**
   * The counts of the store, the most recent first.
   */
  async listCounts(): Promise<CountView[]> {
    const counts = await this.counts.find({ order: { countedAt: 'DESC' } });
    const ids = counts.map((count) => count.id);
    const adjustments = ids.length
      ? await this.adjustments.find({ where: { countId: In(ids) } })
      : [];
    const ingredients = await this.ingredients.find();
    const names = new Map(ingredients.map((row) => [row.id, row.name]));

    return counts.map((count) => {
      const lines = adjustments
        .filter((adjustment) => adjustment.countId === count.id)
        .map((adjustment) => ({
          id: adjustment.id,
          ingredientId: adjustment.ingredientId,
          ingredientName: names.get(adjustment.ingredientId) ?? '',
          countedQuantity: adjustment.countedQuantity,
          systemQuantity: adjustment.systemQuantity,
          difference: adjustment.difference,
          unitCost: adjustment.unitCost,
          totalCost: adjustment.totalCost,
        }));
      return {
        id: count.id,
        countedAt: count.countedAt,
        notes: count.notes,
        createdById: count.createdById,
        createdAt: count.createdAt,
        lines,
        totalDifference: lines.reduce((sum, line) => sum + line.difference, 0),
      };
    });
  }

  /**
   * What the batches of a production really cost.
   *
   * It is the fifo cost of the ingredients they took: what was really paid
   * for what was baked, and not what the ingredient costs today.
   */
  async batchRealCosts(batchIds: string[]): Promise<Map<string, number>> {
    const costs = new Map<string, number>();
    if (batchIds.length === 0) return costs;

    const rows = await this.consumptions.find({
      where: { batchId: In(batchIds) },
    });
    for (const row of rows) {
      costs.set(
        row.batchId,
        (costs.get(row.batchId) ?? 0) + row.quantity * row.unitCost,
      );
    }
    return costs;
  }

  /**
   * The ledger of the movements of the stock.
   *
   * It is a reading over the rows that already exist (the purchases, the
   * consumptions, the wastes and the adjustments): there is no second truth
   * about the stock waiting to disagree with the first one. The most recent
   * movement comes first.
   */
  async movements(filters: {
    type?: MovementType;
    ingredientId?: string;
    from?: string;
    to?: string;
  }): Promise<MovementView[]> {
    const rows: MovementView[] = [];
    const ingredients = await this.ingredients.find();
    const names = new Map(ingredients.map((row) => [row.id, row.name]));
    const only = filters.ingredientId
      ? { ingredientId: filters.ingredientId }
      : {};

    if (!filters.type || filters.type === 'PURCHASE') {
      const purchases = await this.purchases.find({
        where: only,
        order: { purchasedAt: 'DESC' },
      });
      for (const purchase of purchases) {
        rows.push({
          id: purchase.id,
          type: 'PURCHASE',
          ingredientId: purchase.ingredientId,
          ingredientName: names.get(purchase.ingredientId) ?? '',
          quantity: purchase.quantity,
          unitCost: purchase.unitPrice,
          totalCost: purchase.quantity * purchase.unitPrice,
          occurredAt: purchase.purchasedAt,
          description: 'Compra',
          referenceId: purchase.purchaseOrderId,
        });
      }
    }

    if (!filters.type || filters.type === 'CONSUMPTION') {
      const consumptions = await this.consumptions.find({
        where: only,
        order: { createdAt: 'DESC' },
      });
      for (const consumption of consumptions) {
        rows.push({
          id: consumption.id,
          type: 'CONSUMPTION',
          ingredientId: consumption.ingredientId,
          ingredientName: names.get(consumption.ingredientId) ?? '',
          // What leaves the store leaves with a minus sign.
          quantity: -consumption.quantity,
          unitCost: consumption.unitCost,
          totalCost: consumption.quantity * consumption.unitCost,
          occurredAt: consumption.createdAt,
          description: 'Producción',
          referenceId: consumption.batchId,
        });
      }
    }

    if (!filters.type || filters.type === 'WASTE') {
      const wastes = await this.wastes.find({
        where: only,
        order: { createdAt: 'DESC' },
      });
      for (const waste of wastes) {
        rows.push({
          id: waste.id,
          type: 'WASTE',
          ingredientId: waste.ingredientId,
          ingredientName: names.get(waste.ingredientId) ?? '',
          quantity: -waste.quantity,
          unitCost: waste.unitCost,
          // The money of the waste: the quantity times the fifo cost.
          totalCost: waste.quantity * waste.unitCost,
          occurredAt: waste.createdAt,
          description: `Merma: ${waste.reason}`,
          referenceId: waste.id,
        });
      }
    }

    if (!filters.type || filters.type === 'ADJUSTMENT') {
      const adjustments = await this.adjustments.find({
        where: only,
        order: { createdAt: 'DESC' },
      });
      for (const adjustment of adjustments) {
        rows.push({
          id: adjustment.id,
          type: 'ADJUSTMENT',
          ingredientId: adjustment.ingredientId,
          ingredientName: names.get(adjustment.ingredientId) ?? '',
          quantity: adjustment.difference,
          unitCost: adjustment.unitCost,
          totalCost: adjustment.totalCost,
          occurredAt: adjustment.createdAt,
          description: adjustment.reason,
          referenceId: adjustment.id,
        });
      }
    }

    const from = filters.from ? limaDayStart(filters.from) : null;
    const to = filters.to ? limaDayEnd(filters.to) : null;
    return rows
      .filter(
        (row) =>
          (!from || row.occurredAt.getTime() >= from.getTime()) &&
          (!to || row.occurredAt.getTime() <= to.getTime()),
      )
      .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime());
  }

  /**
   * The minimum the backend suggests for an ingredient.
   *
   * It is what the ingredient is consumed at, on average, over the last
   * month, kept for a week. The suggestion is rounded up to the unit the
   * business buys, because a fraction of a kilo of flour is not something
   * anybody buys.
   */
  private suggestMinStock(
    consumedInLastDays: number,
    conversionFactor: number,
  ): number {
    const factor = conversionFactor || 1;
    const daily = consumedInLastDays / SUGGESTION_DAYS;
    const inPurchaseUnits = Math.ceil(
      (daily * SUGGESTION_COVERAGE_DAYS) / factor,
    );
    return inPurchaseUnits * factor;
  }

  /**
   * How much of each ingredient was consumed in the last days.
   */
  private async consumedInLastDays(
    ingredientIds: string[],
  ): Promise<Map<string, number>> {
    const consumed = new Map<string, number>();
    if (ingredientIds.length === 0) return consumed;

    const since = new Date(Date.now() - SUGGESTION_DAYS * 24 * 60 * 60 * 1000);
    const rows = await this.consumptions.find({
      where: {
        ingredientId: In(ingredientIds),
        createdAt: MoreThan(since),
      },
    });
    for (const row of rows) {
      consumed.set(
        row.ingredientId,
        (consumed.get(row.ingredientId) ?? 0) + row.quantity,
      );
    }
    return consumed;
  }

  /**
   * The last purchase of each ingredient: when it was bought and what one
   * usage unit cost.
   */
  private async lastPurchasesByIngredient(
    ingredientIds: string[],
  ): Promise<Map<string, IngredientPurchase>> {
    const last = new Map<string, IngredientPurchase>();
    if (ingredientIds.length === 0) return last;

    const rows = await this.purchases.find({
      where: { ingredientId: In(ingredientIds) },
      order: { purchasedAt: 'DESC' },
    });
    for (const row of rows) {
      if (!last.has(row.ingredientId)) {
        last.set(row.ingredientId, row);
      }
    }
    return last;
  }

  /**
   * Takes the ingredients of a production batch from the stock.
   *
   * It is called inside the transaction of the batch: the batch and the
   * consumption are written together or not at all. Every ingredient is
   * counted, so every one of them is taken.
   *
   * When the stock is short, the batch does not exist: the message says
   * which ingredient is missing and how much of it.
   */
  async consume(
    manager: EntityManager,
    batchId: string,
    requirements: IngredientRequirement[],
  ): Promise<void> {
    if (requirements.length === 0) return;

    const ids = [...new Set(requirements.map((r) => r.ingredientId))];
    const ingredients = await manager.find(Ingredient, {
      where: { id: In(ids) },
      // The ingredients are locked while the units are taken: two batches
      // registered at the same time cannot both take the last of a stock.
      lock: { mode: 'pessimistic_write' },
    });
    const available = await this.availableByIngredient(ids, manager);

    const rows: IngredientConsumption[] = [];
    for (const requirement of requirements) {
      const ingredient = ingredients.find(
        (i) => i.id === requirement.ingredientId,
      );
      if (!ingredient) {
        throw new BadRequestException(
          `El insumo ${requirement.ingredientId} no existe`,
        );
      }
      const free = available.get(ingredient.id) ?? 0;
      if (free < requirement.quantity) {
        const missing = requirement.quantity - free;
        throw new BadRequestException(
          `No hay stock de ${ingredient.name}: faltan ${formatQuantity(missing)} ${ingredient.usageUnit}`,
        );
      }
      // What leaves the store costs what it really cost: the oldest lot
      // first, and the average of the lots it took.
      const { unitCost } = await this.takeFromLots(
        manager,
        ingredient,
        requirement.quantity,
      );
      rows.push(
        manager.create(IngredientConsumption, {
          batchId,
          ingredientId: ingredient.id,
          quantity: requirement.quantity,
          unitCost,
        }),
      );
    }

    if (rows.length > 0) {
      await manager.save(IngredientConsumption, rows);
    }
  }

  /**
   * Takes units of an ingredient from the store, the oldest lot first.
   *
   * That is the fifo: the stock is a pool of lots (the purchases) and the
   * oldest one leaves first. The cost it returns is the weighted average of
   * the lots it took: what that material really cost.
   *
   * The lots are locked while they are taken: two movements registered at
   * the same time cannot take the same unit.
   */
  private async takeFromLots(
    manager: EntityManager,
    ingredient: Ingredient,
    quantity: number,
  ): Promise<{ unitCost: number; totalCost: number }> {
    const repo = manager.getRepository(IngredientPurchase);
    const lots = await repo.find({
      where: { ingredientId: ingredient.id },
      order: { purchasedAt: 'ASC', id: 'ASC' },
      lock: { mode: 'pessimistic_write' },
    });

    let need = quantity;
    let cost = 0;
    let taken = 0;
    const touched: IngredientPurchase[] = [];
    for (const lot of lots) {
      if (need <= 0) break;
      const free = lot.remainingQuantity ?? 0;
      if (free <= 0) continue;
      const take = Math.min(need, free);
      lot.remainingQuantity = free - take;
      touched.push(lot);
      cost += take * lot.unitPrice;
      taken += take;
      need -= take;
    }

    if (touched.length > 0) {
      await repo.save(touched);
    }

    if (need > 0) {
      // No lot was left for this movement: it happened before any purchase
      // (or the history is incomplete). It costs what the ingredient costs
      // today: the best guess available, and better than a zero.
      const factor = ingredient.conversionFactor || 1;
      cost += need * (ingredient.purchasePrice / factor);
      taken += need;
    }

    const unitCost = taken > 0 ? cost / taken : 0;
    return { unitCost, totalCost: cost };
  }

  /**
   * The units of stock each ingredient has: what was bought minus what was
   * used.
   */
  private async availableByIngredient(
    ingredientIds: string[],
    manager?: EntityManager,
  ): Promise<Map<string, number>> {
    const available = new Map<string, number>();
    if (ingredientIds.length === 0) return available;

    const purchases = manager
      ? await manager.find(IngredientPurchase, {
          where: { ingredientId: In(ingredientIds) },
        })
      : await this.purchases.find({
          where: { ingredientId: In(ingredientIds) },
        });
    const consumptions = manager
      ? await manager.find(IngredientConsumption, {
          where: { ingredientId: In(ingredientIds) },
        })
      : await this.consumptions.find({
          where: { ingredientId: In(ingredientIds) },
        });

    for (const purchase of purchases) {
      available.set(
        purchase.ingredientId,
        (available.get(purchase.ingredientId) ?? 0) + purchase.quantity,
      );
    }
    for (const consumption of consumptions) {
      available.set(
        consumption.ingredientId,
        (available.get(consumption.ingredientId) ?? 0) - consumption.quantity,
      );
    }

    // The waste leaves the store like a consumption, and the count corrects
    // what the system believed: both are part of the stock.
    const wastes = manager
      ? await manager.find(IngredientWaste, {
          where: { ingredientId: In(ingredientIds) },
        })
      : await this.wastes.find({
          where: { ingredientId: In(ingredientIds) },
        });
    for (const waste of wastes) {
      available.set(
        waste.ingredientId,
        (available.get(waste.ingredientId) ?? 0) - waste.quantity,
      );
    }

    const adjustments = manager
      ? await manager.find(IngredientAdjustment, {
          where: { ingredientId: In(ingredientIds) },
        })
      : await this.adjustments.find({
          where: { ingredientId: In(ingredientIds) },
        });
    for (const adjustment of adjustments) {
      available.set(
        adjustment.ingredientId,
        (available.get(adjustment.ingredientId) ?? 0) + adjustment.difference,
      );
    }

    return available;
  }

  /**
   * The value of the stock at the fifo prices.
   *
   * It is what is left of each lot, at the price it was bought: the money
   * the store really has in the shelves, and not what the last purchase
   * says it is worth.
   */
  async fifoValueOf(ingredientIds: string[]): Promise<Map<string, number>> {
    const values = new Map<string, number>();
    if (ingredientIds.length === 0) return values;

    const lots = await this.purchases.find({
      where: { ingredientId: In(ingredientIds) },
    });
    for (const lot of lots) {
      const remaining = lot.remainingQuantity ?? 0;
      values.set(
        lot.ingredientId,
        (values.get(lot.ingredientId) ?? 0) + remaining * lot.unitPrice,
      );
    }
    return values;
  }

  /**
   * Recalculates the recipes that use an ingredient, and reprices their
   * products.
   *
   * The cost of a recipe and the price of a product are the same chain as
   * the one that runs when the recipe itself is saved: the same formula, so
   * the numbers cannot drift apart.
   *
   * It is public because the price of an ingredient can also change by hand
   * (a correction of the staff), and that correction has to run the same
   * chain as a purchase.
   *
   * The manager is the one of the transaction of the purchase, when there is
   * one: the price that was just written is the one the chain has to read,
   * and it is only visible inside the transaction that wrote it.
   */
  async repriceRecipesUsing(
    ingredientId: string,
    manager?: EntityManager,
  ): Promise<void> {
    const recipeIngredients = manager
      ? manager.getRepository(RecipeIngredient)
      : this.recipeIngredients;
    const recipes = manager ? manager.getRepository(Recipe) : this.recipes;
    const ingredients = manager
      ? manager.getRepository(Ingredient)
      : this.ingredients;
    const products = manager ? manager.getRepository(Product) : this.products;

    const lines = await recipeIngredients.find({
      where: { ingredientId },
    });
    const recipeIds = [...new Set(lines.map((line) => line.recipeId))];
    if (recipeIds.length === 0) return;

    const found = await recipes.find({
      where: { id: In(recipeIds) },
      relations: { ingredients: true },
    });
    const ingredientIds = [
      ...new Set(
        found.flatMap((recipe) =>
          recipe.ingredients.map((line) => line.ingredientId),
        ),
      ),
    ];
    const rows = await ingredients.find({
      where: { id: In(ingredientIds) },
    });
    const byId = new Map(rows.map((ingredient) => [ingredient.id, ingredient]));

    for (const recipe of found) {
      const { costoProd, precioVenta } = calculateCost(
        recipe.ingredients.map((line) => ({
          ingredientId: line.ingredientId,
          quantityUsed: line.quantityUsed,
        })),
        byId,
        recipe.utilidad,
        recipe.manoObra,
      );
      recipe.totalCost = costoProd;
      recipe.suggestedPrice = precioVenta;
      await recipes.save(recipe);

      // The price of the catalog follows the recipe.
      const catalog = await products.find({
        where: { recipeId: recipe.id },
      });
      const changed = productsToReprice(catalog, precioVenta);
      if (changed.length > 0) {
        await products.save(changed);
      }
    }
  }
}

/**
 * A quantity the way the person reads it: whole numbers without decimals,
 * the rest with two.
 */
function formatQuantity(quantity: number): string {
  return Number.isInteger(quantity) ? String(quantity) : quantity.toFixed(2);
}
