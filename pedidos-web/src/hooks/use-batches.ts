import { useQuery } from '@tanstack/react-query';
import { listBatches } from '../lib/production';

/**
 * The batches of production of a product, the one that expires first on top.
 *
 * Only the staff of the business sees them: the buyer never reaches this
 * route.
 */
export function useBatches(productId: string | undefined) {
  return useQuery({
    queryKey: ['production', 'batches', productId ?? 'all'],
    queryFn: () => listBatches(productId),
    enabled: Boolean(productId),
    staleTime: 15_000,
  });
}
