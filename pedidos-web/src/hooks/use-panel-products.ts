import { useQuery } from '@tanstack/react-query';
import { listPanelProducts } from '../lib/products';

/**
 * The catalog of the business, for the panel of the administration.
 *
 * Every product is here, the hidden ones included: the panel is where they
 * are shown, hidden and exhausted.
 */
export function usePanelProducts() {
  return useQuery({
    queryKey: ['products', 'panel'],
    queryFn: listPanelProducts,
    staleTime: 15_000,
  });
}
