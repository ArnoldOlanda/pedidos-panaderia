import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateProductVisibility, type ProductVisibility } from '../lib/products';
import { toast } from '../lib/toast';

export interface UpdateProductVisibilityInput {
  id: string;
  visibility: ProductVisibility;
}

/**
 * Moves a product in the catalog: visible, hidden or exhausted.
 *
 * The visibility is the backend's business: the client asks for a state and
 * the server moves the product there.
 */
export function useUpdateProductVisibility() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateProductVisibilityInput) =>
      updateProductVisibility(input.id, input.visibility),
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
