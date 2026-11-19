import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteBatch } from '../lib/production';
import { toast } from '../lib/toast';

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
      void qc.invalidateQueries({ queryKey: ['production', 'batches'] });
      void qc.invalidateQueries({ queryKey: ['products'] });
      toast.success('Lote eliminado');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos eliminar el lote' });
    },
  });
}
