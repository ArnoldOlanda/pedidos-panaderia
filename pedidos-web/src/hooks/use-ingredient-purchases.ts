import { useQuery } from '@tanstack/react-query';
import { listIngredientPurchases } from '../lib/ingredients';

/**
 * The purchases of an ingredient, the most recent first.
 *
 * Only the staff of the business sees them: the buyer never reaches this
 * route.
 */
export function useIngredientPurchases(ingredientId: string | undefined) {
  return useQuery({
    queryKey: ['ingredient-purchases', ingredientId ?? 'all'],
    queryFn: () => listIngredientPurchases(ingredientId as string),
    enabled: Boolean(ingredientId),
    staleTime: 15_000,
  });
}
