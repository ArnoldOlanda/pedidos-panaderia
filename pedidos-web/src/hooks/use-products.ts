import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createProduct,
  getProduct,
  listCatalogProducts,
  listPanelProducts,
  updateProductListing,
  updateProductStock,
  updateProductVisibility,
  type ProductVisibility,
} from '../lib/products';
import { toast } from '../lib/toast';

export const productKeys = {
  all: ['products'] as const,
  catalog: ['products', 'catalog'] as const,
  panel: ['products', 'panel'] as const,
  detail: (id: string | undefined) => ['products', id] as const,
};

/**
 * The public catalog: the permanent entries of the menu.
 *
 * The exhausted ones come marked as such; the hidden ones are not in it.
 */
export function useCatalogProducts() {
  return useQuery({
    queryKey: productKeys.catalog,
    queryFn: listCatalogProducts,
    staleTime: 30_000,
  });
}

/**
 * The catalog of the business, for the panel of the administration.
 *
 * Every product is here, the hidden ones included: the panel is where they
 * are shown, hidden and exhausted.
 */
export function usePanelProducts() {
  return useQuery({
    queryKey: productKeys.panel,
    queryFn: listPanelProducts,
    staleTime: 15_000,
  });
}

export function useProduct(id: string | undefined) {
  return useQuery({
    queryKey: productKeys.detail(id),
    queryFn: () => getProduct(id as string),
    enabled: Boolean(id),
    staleTime: 30_000,
  });
}

/**
 * What adding a product to the catalog needs.
 *
 * The price is not part of it: it comes from the recipe, which already knows
 * the cost of the ingredients, the labour and the utility. The photograph
 * and the description are the listing of the product: both are optional.
 */
export interface PublishProductInput {
  recipeId: string;
  name: string;
  /** The photograph of the product, when it is added with one. */
  imageUrl?: string;
  /** What the product is, in words. */
  description?: string;
}

export function usePublishProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PublishProductInput) => createProduct(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: productKeys.all });
      toast.success('Producto agregado al catálogo');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos agregar el producto al catálogo' });
    },
  });
}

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
      void qc.invalidateQueries({ queryKey: productKeys.all });
      toast.success('Producto actualizado');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos actualizar el producto' });
    },
  });
}

export interface UpdateProductStockInput {
  id: string;
  /** Whether the product is sold from its production batches. */
  stockTracked: boolean;
}

/**
 * Turns the stock control of a product on or off.
 *
 * With the control on, the product is sold from its production batches and
 * the catalog says what is available; with it off, it keeps being sold as
 * before, without stock.
 */
export function useUpdateProductStock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateProductStockInput) =>
      updateProductStock(input.id, input.stockTracked),
    onSuccess: (_data, variables) => {
      // The product is in the panel and in the public catalog.
      void qc.invalidateQueries({ queryKey: productKeys.all });
      toast.success(
        variables.stockTracked
          ? 'Control de stock activado'
          : 'Control de stock desactivado',
      );
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos cambiar el control de stock' });
    },
  });
}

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
      void qc.invalidateQueries({ queryKey: productKeys.all });
      toast.success('Producto actualizado');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos actualizar el producto' });
    },
  });
}
