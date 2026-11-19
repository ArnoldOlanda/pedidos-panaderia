import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createIngredientPurchase } from '../lib/ingredients';
import type { CreatePurchaseInput } from '../lib/ingredients';
import { toast } from '../lib/toast';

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
      void qc.invalidateQueries({ queryKey: ['ingredients'] });
      void qc.invalidateQueries({
        queryKey: ['ingredient-purchases', variables.ingredientId],
      });
      toast.success('Compra registrada');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos registrar la compra' });
    },
  });
}
