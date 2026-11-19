import { api } from './api';

export type IngredientUnit = 'G' | 'KG' | 'ML' | 'L' | 'UNIT';

export const INGREDIENT_UNITS: readonly IngredientUnit[] = [
  'G',
  'KG',
  'ML',
  'L',
  'UNIT',
];

// Single source of truth for the Spanish copy of each unit so pages never
// inline these strings.
export const INGREDIENT_UNIT_LABELS: Record<IngredientUnit, string> = {
  G: 'g',
  KG: 'kg',
  ML: 'ml',
  L: 'l',
  UNIT: 'unidad',
};

export interface Ingredient {
  id: string;
  name: string;
  usageUnit: IngredientUnit;
  purchaseUnit: IngredientUnit;
  conversionFactor: number;
  purchasePrice: number;
  /**
   * Whether the stock of the ingredient is counted.
   *
   * Not every ingredient is weighed: with the control on the stock is what
   * was bought minus what was used; with it off the price still counts (it
   * is the cost of the recipe) but the stock is not.
   */
  stockTracked: boolean;
  /**
   * The stock that is left, in usage units (grams, milliliters, units).
   *
   * It is `null` when the stock of this ingredient is not counted: the null
   * says "the stock is not counted", not "there is nothing left".
   */
  available: number | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * A purchase to a supplier, as the panel sees it.
 *
 * The purchase is answered in both units: `quantity`/`unitPrice` are the
 * usage units (what the stock and the recipes speak) and
 * `purchaseQuantity`/`purchaseUnitPrice` are the purchase units (what the
 * business bought and paid).
 */
export interface IngredientPurchase {
  id: string;
  ingredientId: string;
  ingredientName: string;
  /** How much was bought, in usage units. */
  quantity: number;
  /** What one usage unit cost. */
  unitPrice: number;
  /** How much was bought, in the purchase unit. */
  purchaseQuantity: number;
  /** What one purchase unit cost. */
  purchaseUnitPrice: number;
  purchasedAt: string;
  supplier: string | null;
  createdById: string;
  createdAt: string;
}

/** What the registration of a purchase needs. */
export interface CreatePurchaseInput {
  /** How much was bought, in the purchase unit of the ingredient. */
  quantity: number;
  /** What one purchase unit cost. */
  unitPrice: number;
  /** When it was bought (ISO). It is now, when the client does not say. */
  purchasedAt?: string;
  /** Who it was bought from. It is optional. */
  supplier?: string;
}

/**
 * A quantity the way the person reads it: whole numbers without decimals,
 * the rest with at most two.
 */
export function formatQuantity(quantity: number): string {
  if (!Number.isFinite(quantity)) return '—';
  return new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 }).format(
    quantity,
  );
}

/**
 * The stock that is left, the way the panel reads it: "3 kg".
 *
 * It is "—" when the stock of the ingredient is not counted: the dash says
 * "not counted", not "there is nothing left".
 */
export function stockLabel(ingredient: Ingredient): string {
  if (!ingredient.stockTracked || ingredient.available === null) return '—';
  return `${formatQuantity(ingredient.available)} ${INGREDIENT_UNIT_LABELS[ingredient.usageUnit]}`;
}

export function conversionLabel(ingredient: Ingredient): string {
  return `1 ${INGREDIENT_UNIT_LABELS[ingredient.purchaseUnit]} = ${ingredient.conversionFactor} ${INGREDIENT_UNIT_LABELS[ingredient.usageUnit]}`;
}

export interface CreateIngredientInput {
  name: string;
  usageUnit: IngredientUnit;
  purchaseUnit: IngredientUnit;
  conversionFactor: number;
  purchasePrice: number;
}

export interface UpdateIngredientInput extends Partial<CreateIngredientInput> {
  /** Turns the stock control of the ingredient on or off. */
  stockTracked?: boolean;
}

// Allowed usage/purchase unit combination exposed by the backend reference
// endpoint. conversionFactor = how many usage units fit in one purchase unit.
export interface UnitPair {
  usageUnit: IngredientUnit;
  purchaseUnit: IngredientUnit;
  conversionFactor: number;
}

export async function listIngredients(): Promise<Ingredient[]> {
  const { data } = await api.get<Ingredient[]>('/ingredients');
  return data;
}

export async function getIngredient(id: string): Promise<Ingredient> {
  const { data } = await api.get<Ingredient>(`/ingredients/${id}`);
  return data;
}

export async function createIngredient(
  input: CreateIngredientInput,
): Promise<Ingredient> {
  const { data } = await api.post<Ingredient>('/ingredients', input);
  return data;
}

export async function updateIngredient(
  id: string,
  input: UpdateIngredientInput,
): Promise<Ingredient> {
  const { data } = await api.patch<Ingredient>(`/ingredients/${id}`, input);
  return data;
}

export async function deleteIngredient(id: string): Promise<void> {
  await api.delete(`/ingredients/${id}`);
}

/**
 * Turns the stock control of an ingredient on or off.
 *
 * It is the same route that edits the price: the control of the stock is a
 * property of the ingredient, not a second resource.
 */
export async function updateIngredientStock(
  id: string,
  stockTracked: boolean,
): Promise<Ingredient> {
  const { data } = await api.patch<Ingredient>(`/ingredients/${id}`, {
    stockTracked,
  });
  return data;
}

/**
 * The purchases of an ingredient, the most recent first.
 */
export async function listIngredientPurchases(
  ingredientId: string,
): Promise<IngredientPurchase[]> {
  const { data } = await api.get<IngredientPurchase[]>(
    `/ingredients/${ingredientId}/purchases`,
  );
  return data;
}

/**
 * Registers a purchase to a supplier.
 *
 * The quantity and the price are in the purchase unit of the ingredient
 * ("3 kg at S/ 6.50 the kg"): the backend converts them to usage units and
 * answers with the purchase in both units.
 */
export async function createIngredientPurchase(
  ingredientId: string,
  input: CreatePurchaseInput,
): Promise<IngredientPurchase> {
  const { data } = await api.post<IngredientPurchase>(
    `/ingredients/${ingredientId}/purchases`,
    input,
  );
  return data;
}

export async function fetchUnitPairs(): Promise<UnitPair[]> {
  const { data } = await api.get<UnitPair[]>('/ingredients/units');
  return data;
}
