import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getInventory, setMinStock } from '../lib/inventory';
import { toast } from '../lib/toast';

export const inventoryKeys = {
  all: ['inventory'] as const,
};

/**
 * The inventory of the business.
 *
 * It is read by the team and written by the owner: the minimum of each
 * ingredient is the owner's number.
 */
export function useInventory() {
  return useQuery({
    queryKey: inventoryKeys.all,
    queryFn: getInventory,
    staleTime: 15_000,
  });
}

export interface SetMinStockVariables {
  id: string;
  /** The minimum, in usage units. */
  minStock: number;
}

/**
 * Sets the minimum of an ingredient.
 *
 * The backend answers with the ingredient it saved: if the minimum did not
 * move, the write did not happen and the panel would lie about it.
 */
export function useSetMinStock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (variables: SetMinStockVariables) =>
      setMinStock(variables.id, variables.minStock),
    onSuccess: (data, variables) => {
      void qc.invalidateQueries({ queryKey: inventoryKeys.all });
      if (data.minStock !== variables.minStock) {
        toast.error('No pudimos guardar el mínimo', {
          fallback: 'No pudimos guardar el mínimo',
        });
        return;
      }
      toast.success('Mínimo guardado');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos guardar el mínimo' });
    },
  });
}
