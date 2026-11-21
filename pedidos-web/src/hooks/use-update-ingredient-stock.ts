import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateIngredientStock } from '../lib/ingredients';
import { toast } from '../lib/toast';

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
      void qc.invalidateQueries({ queryKey: ['ingredients'] });
      // The backend answers with the ingredient it saved: if the control did
      // not move, the write did not happen and the panel would lie about it.
      if (data.stockTracked !== variables.stockTracked) {
        toast.error('No pudimos cambiar el control de stock', {
          fallback: 'No pudimos cambiar el control de stock',
        });
        return;
      }
      void qc.invalidateQueries({ queryKey: ['ingredients', variables.id] });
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
