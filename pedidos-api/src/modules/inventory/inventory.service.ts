import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { Ingredient } from '../ingredients/ingredient.entity';
import { Product } from '../products/product.entity';
import { Recipe } from '../recipes/recipe.entity';
import { RecipeIngredient } from '../recipes/recipe-ingredient.entity';
import {
  calculateCost,
  productsToReprice,
} from '../recipes/costing';
import { CreatePurchaseDto } from './dto/create-purchase.dto';
import { IngredientConsumption } from './ingredient-consumption.entity';
import { IngredientPurchase } from './ingredient-purchase.entity';

/** What the panel sees of a purchase. */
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

/** What a production batch needs from the stock. */
export interface IngredientRequirement {
  ingredientId: string;
  /** How many usage units the batch takes. */
  quantity: number;
}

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
   * Registers a purchase to a supplier.
   *
   * The purchase is the price of the ingredient from now on: the recipes
   * that use it are recalculated and their products are repriced, in the
   * same operation, so the catalog never shows a price that is already old.
   */
  async registerPurchase(
    ingredientId: string,
    dto: CreatePurchaseDto,
    createdById: string,
  ): Promise<PurchaseView> {
    const ingredient = await this.ingredients.findOne({
      where: { id: ingredientId },
    });
    if (!ingredient) {
      throw new NotFoundException('El insumo no existe');
    }

    // The business buys in purchase units ("3 KG at S/ 6.50 the KG"); the
    // stock and the recipes speak in usage units ("3000 g").
    const quantity = dto.quantity * ingredient.conversionFactor;
    const unitPrice =
      ingredient.conversionFactor > 0
        ? dto.unitPrice / ingredient.conversionFactor
        : 0;

    const purchase = this.purchases.create({
      ingredientId,
      quantity,
      unitPrice,
      purchasedAt: dto.purchasedAt ?? new Date(),
      supplier: dto.supplier?.trim() ? dto.supplier.trim() : null,
      createdById,
    });
    const saved = await this.purchases.save(purchase);

    // The price of the ingredient is the last one that was paid.
    ingredient.purchasePrice = dto.unitPrice;
    await this.ingredients.save(ingredient);

    // The cost flows: the recipes that use the ingredient, and the products
    // made with those recipes.
    await this.repriceRecipesUsing(ingredientId);

    return this.toView(saved, ingredient);
  }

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
    return rows.map((row) => this.toView(row, ingredient));
  }

  /**
   * The stock of each ingredient.
   *
   * It is `null` for the ingredients whose stock is not counted: `null`
   * means "not counted", not "none".
   */
  async stockOf(
    ingredientIds: string[],
  ): Promise<Map<string, number | null>> {
    const stock = new Map<string, number | null>();
    if (ingredientIds.length === 0) return stock;

    const ingredients = await this.ingredients.find({
      where: { id: In(ingredientIds) },
    });
    const available = await this.availableByIngredient(ingredientIds);
    for (const ingredient of ingredients) {
      stock.set(
        ingredient.id,
        ingredient.stockTracked ? (available.get(ingredient.id) ?? 0) : null,
      );
    }
    return stock;
  }

  /**
   * Takes the ingredients of a production batch from the stock.
   *
   * It is called inside the transaction of the batch: the batch and the
   * consumption are written together or not at all. An ingredient whose
   * stock is not counted is not taken (it has no stock to take).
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
      const ingredient = ingredients.find((i) => i.id === requirement.ingredientId);
      if (!ingredient) {
        throw new BadRequestException(
          `El insumo ${requirement.ingredientId} no existe`,
        );
      }
      // The stock of this ingredient is not counted: there is nothing to
      // take from it.
      if (!ingredient.stockTracked) continue;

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
   */
  async repriceRecipesUsing(ingredientId: string): Promise<void> {
    const lines = await this.recipeIngredients.find({
      where: { ingredientId },
    });
    const recipeIds = [...new Set(lines.map((line) => line.recipeId))];
    if (recipeIds.length === 0) return;

    const recipes = await this.recipes.find({
      where: { id: In(recipeIds) },
      relations: { ingredients: true },
    });
    const ingredientIds = [
      ...new Set(
        recipes.flatMap((recipe) =>
          recipe.ingredients.map((line) => line.ingredientId),
        ),
      ),
    ];
    const ingredients = await this.ingredients.find({
      where: { id: In(ingredientIds) },
    });
    const byId = new Map(ingredients.map((ingredient) => [ingredient.id, ingredient]));

    for (const recipe of recipes) {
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
      await this.recipes.save(recipe);

      // The price of the catalog follows the recipe.
      const products = await this.products.find({
        where: { recipeId: recipe.id },
      });
      const changed = productsToReprice(products, precioVenta);
      if (changed.length > 0) {
        await this.products.save(changed);
      }
    }
  }

  /**
   * The shape the panel sees.
   *
   * It carries the purchase in both units: the one that was stored (usage
   * units) and the one the business thinks in (purchase units), so the
   * panel never has to do the conversion itself.
   */
  private toView(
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
}

/**
 * A quantity the way the person reads it: whole numbers without decimals,
 * the rest with two.
 */
function formatQuantity(quantity: number): string {
  return Number.isInteger(quantity) ? String(quantity) : quantity.toFixed(2);
}
