import { api } from './api';

export type IngredientUnit = 'G' | 'KG' | 'ML' | 'L' | 'UNIT';

/**
 * One ingredient, as the inventory shows it.
 *
 * The stock and the minimum speak in usage units (grams, milliliters,
 * units): that is the unit the recipes use and the one the stock is counted
 * in. The prices speak in purchase units: that is what the business pays.
 */
export interface InventoryItem {
  id: string;
  name: string;
  usageUnit: IngredientUnit;
  purchaseUnit: IngredientUnit;
  /** How many usage units fit in one purchase unit (1000: 1 kg is 1000 g). */
  conversionFactor: number;
  /** What one purchase unit costs (the last price paid). */
  purchasePrice: number;
  /** The stock that is left, in usage units. */
  stock: number;
  /** The stock that is left, in purchase units. */
  stockInPurchaseUnits: number;
  /** The minimum of the owner, in usage units. Zero when it was never set. */
  minStock: number;
  /** The minimum the backend suggests, in usage units. */
  suggestedMinStock: number;
  /** Whether the stock is below the minimum. */
  isBelowMinimum: boolean;
  /** The money of the stock of this ingredient, at the last price paid. */
  unitValue: number;
  /** When the ingredient was bought the last time. */
  lastPurchasedAt: string | null;
  /** What one purchase unit cost the last time it was bought. */
  lastPurchasePrice: number | null;
}

/**
 * What the business has to buy, and how much.
 *
 * The quantity is in purchase units: that is how the business buys and
 * pays.
 */
export interface PurchaseSuggestionLine {
  ingredientId: string;
  ingredientName: string;
  purchaseUnit: IngredientUnit;
  /** How much to buy, in purchase units. */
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
  items: InventoryItem[];
  /** The money of the stock, at the last price paid. */
  totalValue: number;
  /** How many ingredients are below their minimum. */
  lowStockCount: number;
  /** What to buy. */
  purchaseSuggestion: PurchaseSuggestionLine[];
}

/**
 * The inventory of the business.
 *
 * The team reads it: knowing what is left of each ingredient is part of the
 * daily work.
 */
export async function getInventory(): Promise<InventoryView> {
  const { data } = await api.get<InventoryView>('/inventory');
  return data;
}

/**
 * Sets the minimum of an ingredient.
 *
 * It is the owner's number: the backend suggests one, but this is the one
 * that counts. Only the owner can write it.
 */
export async function setMinStock(
  id: string,
  minStock: number,
): Promise<InventoryItem> {
  const { data } = await api.patch<InventoryItem>(
    `/inventory/ingredients/${id}`,
    { minStock },
  );
  return data;
}
