import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  updateProductListing,
} from '../lib/products';
import { toast } from '../lib/toast';

/**
 * What the listing of a product can change.
 *
 * The photograph and the description accept `null`: it is how a photograph
 * and a description are taken away.
 */
export interface ProductListingValues {
  name?: string;
  imageUrl?: string | null;
  description?: string | null;
}

/**
 * Changes the listing of a product: its name, its photograph and its
 * description.
 *
 * The price does not move: it comes from the recipe, and the server refuses
 * to write it.
 */
export function useUpdateProductListing() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ProductListingValues & { id: string }) => {
      const payload = {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
      };
      return updateProductListing(input.id, payload);
    },
    onSuccess: () => {
      // The product is in the panel and in the public catalog.
      void qc.invalidateQueries({ queryKey: ['products'] });
      toast.success('Producto actualizado');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos actualizar el producto' });
    },
  });
}
