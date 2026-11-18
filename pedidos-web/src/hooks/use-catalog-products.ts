import { useQuery } from '@tanstack/react-query';
import { listCatalogProducts } from '../lib/products';

/**
 * The public catalog: the permanent entries of the menu.
 *
 * The exhausted ones come marked as such; the hidden ones are not in it.
 */
export function useCatalogProducts() {
  return useQuery({
    queryKey: ['products', 'catalog'],
    queryFn: listCatalogProducts,
    staleTime: 30_000,
  });
}
