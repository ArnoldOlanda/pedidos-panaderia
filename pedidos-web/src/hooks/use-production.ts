import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createBatch,
  deleteBatch,
  getCostReport,
  listBatches,
  writeOffBatch,
  type CreateBatchInput,
  type CreateBatchWasteInput,
} from '../lib/production';
import { toast } from '../lib/toast';
import { productKeys } from './use-products';

export const productionKeys = {
  all: ['production'] as const,
  batches: ['production', 'batches'] as const,
  batchesByProduct: (productId: string | undefined) =>
    ['production', 'batches', productId ?? 'all'] as const,
  costs: ['production', 'costs'] as const,
};

/**
 * The batches of production of a product, the one that expires first on top.
 *
 * Only the staff of the business sees them: the buyer never reaches this
 * route.
 */
export function useBatches(productId: string | undefined) {
  return useQuery({
    queryKey: productionKeys.batchesByProduct(productId),
    queryFn: () => listBatches(productId),
    enabled: Boolean(productId),
    staleTime: 15_000,
  });
}

/**
 * Registers a batch of production.
 *
 * A new batch changes what the catalog can offer, so the products are
 * invalidated too: the availability of the product is the sum of its batches.
 */
export function useCreateBatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateBatchInput) => createBatch(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: productionKeys.batches });
      void qc.invalidateQueries({ queryKey: productKeys.all });
      toast.success('Producción registrada');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos registrar la producción' });
    },
  });
}

/**
 * Removes a batch of production.
 *
 * The backend refuses it (409) when the batch has reservations: those units
 * are already promised to an order, and the message says so.
 */
export function useDeleteBatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteBatch(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: productionKeys.batches });
      void qc.invalidateQueries({ queryKey: productKeys.all });
      toast.success('Lote eliminado');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos eliminar el lote' });
    },
  });
}

/**
 * Writes off units of a batch: they cannot be sold anymore.
 *
 * The units leave the shelf, so the availability of the batch and the cost
 * of the production move.
 */
export function useWriteOffBatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: CreateBatchWasteInput }) =>
      writeOffBatch(id, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: productionKeys.batches });
      void qc.invalidateQueries({ queryKey: productionKeys.costs });
      void qc.invalidateQueries({ queryKey: productKeys.all });
      toast.success('Unidades dadas de baja');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos dar de baja las unidades' });
    },
  });
}

/**
 * What the production really cost.
 */
export function useCostReport() {
  return useQuery({
    queryKey: productionKeys.costs,
    queryFn: getCostReport,
    staleTime: 15_000,
  });
}
