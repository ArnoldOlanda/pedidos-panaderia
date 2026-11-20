import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createIngredient,
  createIngredientPurchase,
  deleteIngredient,
  fetchUnitPairs,
  getIngredient,
  listIngredientPurchases,
  listIngredients,
  updateIngredient,
  updateIngredientStock,
  type CreateIngredientInput,
  type CreatePurchaseInput,
  type UpdateIngredientInput,
} from '../lib/ingredients';
import { toast } from '../lib/toast';

export const ingredientKeys = {
  all: ['ingredients'] as const,
  detail: (id: string | undefined) => ['ingredients', id] as const,
  unitPairs: ['ingredient-unit-pairs'] as const,
  purchases: (ingredientId: string | undefined) =>
    ['ingredient-purchases', ingredientId ?? 'all'] as const,
};

// The catalog is cached for 60s by default, which is fine for browsing it.
// Callers that reconcile the catalog against server-computed values (the recipe
// form previews `suggestedPrice`) can opt into `refetchOnMount: 'always'` so the
// preview never reads a stale price. React Query v5 accepts 'always' here.
export function useIngredients(options?: {
  refetchOnMount?: boolean | 'always';
}) {
  return useQuery({
    queryKey: ingredientKeys.all,
    queryFn: listIngredients,
    staleTime: 60_000,
    ...options,
  });
}

export function useIngredient(id: string | undefined) {
  return useQuery({
    queryKey: ingredientKeys.detail(id),
    queryFn: () => getIngredient(id as string),
    enabled: Boolean(id),
    staleTime: 60_000,
  });
}

// The allowed usage/purchase unit pairs are static reference data served by
// the backend; caching them for the session avoids refetching the table.
export function useUnitPairs() {
  return useQuery({
    queryKey: ingredientKeys.unitPairs,
    queryFn: fetchUnitPairs,
    staleTime: Infinity,
  });
}

/**
 * The purchases of an ingredient, the most recent first.
 *
 * Only the staff of the business sees them: the buyer never reaches this
 * route.
 */
export function useIngredientPurchases(ingredientId: string | undefined) {
  return useQuery({
    queryKey: ingredientKeys.purchases(ingredientId),
    queryFn: () => listIngredientPurchases(ingredientId as string),
    enabled: Boolean(ingredientId),
    staleTime: 15_000,
  });
}

export function useCreateIngredient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateIngredientInput) => createIngredient(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ingredientKeys.all });
      toast.success('Insumo creado');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos crear el insumo' });
    },
  });
}

export function useUpdateIngredient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateIngredientInput }) =>
      updateIngredient(id, input),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({ queryKey: ingredientKeys.all });
      void qc.invalidateQueries({ queryKey: ingredientKeys.detail(variables.id) });
      toast.success('Insumo actualizado');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos actualizar el insumo' });
    },
  });
}

export function useDeleteIngredient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteIngredient(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ingredientKeys.all });
      toast.success('Insumo eliminado');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos eliminar el insumo' });
    },
  });
}

export interface UpdateIngredientStockInput {
  id: string;
  /** Whether the stock of the ingredient is counted. */
  stockTracked: boolean;
}

/**
 * Turns the stock control of an ingredient on or off.
 *
 * With the control on, the stock is what was bought minus what was used and
 * producing takes from it; with it off, the ingredient keeps being used as
 * before: its price counts, its stock does not.
 */
export function useUpdateIngredientStock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateIngredientStockInput) =>
      updateIngredientStock(input.id, input.stockTracked),
    onSuccess: (data, variables) => {
      void qc.invalidateQueries({ queryKey: ingredientKeys.all });
      // The backend answers with the ingredient it saved: if the control did
      // not move, the write did not happen and the panel would lie about it.
      if (data.stockTracked !== variables.stockTracked) {
        toast.error('No pudimos cambiar el control de stock', {
          fallback: 'No pudimos cambiar el control de stock',
        });
        return;
      }
      void qc.invalidateQueries({ queryKey: ingredientKeys.detail(variables.id) });
      toast.success(
        variables.stockTracked
          ? 'Control de stock activado'
          : 'Control de stock desactivado',
      );
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos cambiar el control de stock' });
    },
  });
}

export interface CreatePurchaseVariables {
  ingredientId: string;
  input: CreatePurchaseInput;
}

/**
 * Registers a purchase to a supplier.
 *
 * A purchase is the price of the ingredient from now on: the backend writes
 * it, recalculates the recipes that use the ingredient and reprices their
 * products, so the catalog and the panel tell the same story.
 */
export function useCreatePurchase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ingredientId, input }: CreatePurchaseVariables) =>
      createIngredientPurchase(ingredientId, input),
    onSuccess: (_data, variables) => {
      // The purchase changes the price of the ingredient and its stock, and
      // it is a new row of the history of that ingredient.
      void qc.invalidateQueries({ queryKey: ingredientKeys.all });
      void qc.invalidateQueries({
        queryKey: ingredientKeys.purchases(variables.ingredientId),
      });
      toast.success('Compra registrada');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos registrar la compra' });
    },
  });
}
