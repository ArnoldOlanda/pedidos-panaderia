import { BadRequestException } from '@nestjs/common';

/**
 * The cost of a recipe, and the price that comes out of it.
 *
 * These are **pure functions**, not a service: two modules need the same
 * formula (the recipes and the inventory, which reprices them when the
 * price of an ingredient changes) and a shared file does not create a
 * dependency between modules. A service would.
 */

/** A line of a recipe: how much of an ingredient goes into one unit. */
export interface RecipeCostLine {
  ingredientId: string;
  quantityUsed: number;
}

/** What the cost needs to know about an ingredient. */
export interface IngredientCost {
  id: string;
  /** What one purchase unit costs. */
  purchasePrice: number;
  /** How many usage units are in one purchase unit. */
  conversionFactor: number;
}

/** The numbers of a cost, from the raw ingredients to the sale price. */
export interface CostBreakdown {
  costoInsumos: number;
  igv: number;
  manoObra: number;
  costoProd: number;
  precioVenta: number;
}

/**
 * The cost of a recipe.
 *
 * The price of an ingredient is what one **purchase unit** costs, so the
 * cost of what the recipe uses is that price divided by the conversion
 * factor (how many usage units are in a purchase unit).
 */
export function calculateCost(
  lines: RecipeCostLine[],
  ingredientsById: Map<string, IngredientCost>,
  utilidad: number,
  manoObra: number,
): CostBreakdown {
  const costoInsumos = lines.reduce((sum, line) => {
    const ingredient = ingredientsById.get(line.ingredientId);
    if (!ingredient) {
      throw new BadRequestException(
        `ingrediente ${line.ingredientId} no encontrado`,
      );
    }
    const unitCost = ingredient.purchasePrice / ingredient.conversionFactor;
    return sum + line.quantityUsed * unitCost;
  }, 0);
  const igv = costoInsumos * 0.18;
  const costoManoObra = costoInsumos * (manoObra / 100);
  const costoProd = costoInsumos + igv + costoManoObra;
  const precioVenta = costoProd * (1 + utilidad / 100);
  return { costoInsumos, igv, manoObra: costoManoObra, costoProd, precioVenta };
}

/**
 * The products whose price is not the price of their recipe anymore.
 *
 * The product carries the price that is charged, and the recipe only
 * informs: the products that are out of date are the ones that have to be
 * saved with the new price.
 */
export function productsToReprice<T extends { price: number }>(
  products: T[],
  price: number,
): T[] {
  return products
    .filter((product) => product.price !== price)
    .map((product) => {
      product.price = price;
      return product;
    });
}
