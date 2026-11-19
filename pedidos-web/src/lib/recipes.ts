import { api } from './api';
import type { Ingredient } from './ingredients';

// Read shape of a persisted recipe line: the backend joins the shared insumo so
// the UI can show its name and derive the unit label/cost from the catalog.
export interface RecipeIngredient {
  id: string;
  recipeId: string;
  ingredientId: string;
  quantityUsed: number;
  position: number;
  ingredient: Ingredient;
}

// Write shape: the recipe stores only the insumo reference and the quantity.
// Unit pairs and price belong to the insumo catalog, so the recipe never sends
// a unit or a price.
export interface RecipeIngredientInput {
  ingredientId: string;
  quantityUsed: number;
}

export interface Recipe {
  id: string;
  name: string;
  ingredients: RecipeIngredient[];
  utilidad: number;
  manoObra: number;
  totalCost: number;
  suggestedPrice: number;
  /**
   * How many days what this recipe makes keeps, or null when the recipe does
   * not say. It is the default expiration of the production batches made with
   * it.
   */
  shelfLifeDays: number | null;
  createdById: string;
  createdAt: string;
}

export interface CreateRecipeInput {
  name: string;
  ingredients: RecipeIngredientInput[];
  utilidad?: number;
  manoObra?: number;
  /**
   * Days what the recipe makes keeps: the default expiration of its batches.
   *
   * It is `null` when the field was emptied: the recipe had a useful life
   * and does not have one anymore.
   */
  shelfLifeDays?: number | null;
}

export type UpdateRecipeInput = Partial<CreateRecipeInput>;

/**
 * The shape the recipe form submits.
 *
 * It is the write shape of the recipe plus the useful life, which is
 * optional: a recipe without useful life is a recipe whose batches have to
 * bring their own expiration.
 */
export interface RecipeFormInput {
  name: string;
  ingredients: RecipeIngredientInput[];
  utilidad: number;
  manoObra: number;
  shelfLifeDays?: number;
}

export async function listRecipes(): Promise<Recipe[]> {
  const { data } = await api.get<Recipe[]>('/recipes');
  return data;
}

export async function getRecipe(id: string): Promise<Recipe> {
  const { data } = await api.get<Recipe>(`/recipes/${id}`);
  return data;
}

export async function createRecipe(input: CreateRecipeInput): Promise<Recipe> {
  const { data } = await api.post<Recipe>('/recipes', input);
  return data;
}

export async function updateRecipe(
  id: string,
  input: UpdateRecipeInput,
): Promise<Recipe> {
  const { data } = await api.patch<Recipe>(`/recipes/${id}`, input);
  return data;
}

export async function deleteRecipe(id: string): Promise<void> {
  await api.delete(`/recipes/${id}`);
}
