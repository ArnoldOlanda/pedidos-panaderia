import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createBatch, type CreateBatchInput } from '../lib/production';
import { toast } from '../lib/toast';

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
      void qc.invalidateQueries({ queryKey: ['production', 'batches'] });
      void qc.invalidateQueries({ queryKey: ['products'] });
      toast.success('Producción registrada');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos registrar la producción' });
    },
  });
}
