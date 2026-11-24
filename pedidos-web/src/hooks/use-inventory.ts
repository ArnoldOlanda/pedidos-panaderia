import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createCount,
  createWaste,
  getInventory,
  listCounts,
  listMovements,
  setMinStock,
  type CreateWasteInput,
  type MovementFilters,
} from '../lib/inventory';
import { toast } from '../lib/toast';

export const inventoryKeys = {
  all: ['inventory'] as const,
  movements: (filters?: MovementFilters) =>
    ['inventory', 'movements', filters ?? {}] as const,
  counts: ['inventory', 'counts'] as const,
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

/**
 * The ledger of the movements of the stock.
 */
export function useMovements(filters?: MovementFilters) {
  return useQuery({
    queryKey: inventoryKeys.movements(filters),
    queryFn: () => listMovements(filters),
    staleTime: 15_000,
  });
}

/**
 * Registers the waste of an ingredient.
 *
 * The waste leaves the store: the stock of that ingredient moves, and the
 * inventory on screen is stale until it is read again.
 */
export function useCreateWaste() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateWasteInput) => createWaste(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: inventoryKeys.all });
      void qc.invalidateQueries({ queryKey: inventoryKeys.movements() });
      void qc.invalidateQueries({ queryKey: inventoryKeys.counts });
      toast.success('Merma registrada');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos registrar la merma' });
    },
  });
}

/** The counts of the store. */
export function useCounts() {
  return useQuery({
    queryKey: inventoryKeys.counts,
    queryFn: listCounts,
    staleTime: 15_000,
  });
}

/**
 * Registers a physical count of the store.
 *
 * The stock of the counted ingredients moves, and the ledger gets the
 * adjustments of the count.
 */
export function useCreateCount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      countedAt?: string;
      notes?: string;
      lines: { ingredientId: string; countedQuantity: number }[];
    }) => createCount(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: inventoryKeys.all });
      void qc.invalidateQueries({ queryKey: inventoryKeys.movements() });
      void qc.invalidateQueries({ queryKey: inventoryKeys.counts });
      toast.success('Conteo registrado');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos registrar el conteo' });
    },
  });
}
