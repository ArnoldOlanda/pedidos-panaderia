import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, MoreThan, Repository } from 'typeorm';
import { Ingredient, IngredientUnit } from '../ingredients/ingredient.entity';
import { Product } from '../products/product.entity';
import { Recipe } from '../recipes/recipe.entity';
import { RecipeIngredient } from '../recipes/recipe-ingredient.entity';
import {
  calculateCost,
  productsToReprice,
} from '../recipes/costing';
import { IngredientConsumption } from './ingredient-consumption.entity';
import { IngredientPurchase } from './ingredient-purchase.entity';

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
  /** How many ingredients are below their minimum. */
  lowStockCount: number;
  /** What to buy. */
  purchaseSuggestion: PurchaseSuggestionLine[];
}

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
      rows.push(
        manager.create(IngredientConsumption, {
          batchId,
          ingredientId: ingredient.id,
          quantity: requirement.quantity,
        }),
      );
    }

    if (rows.length > 0) {
      await manager.save(IngredientConsumption, rows);
    }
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
    return available;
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
