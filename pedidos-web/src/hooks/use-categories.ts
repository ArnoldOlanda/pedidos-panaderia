import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
  type CreateCategoryInput,
  type UpdateCategoryInput,
} from '../lib/categories';
import { toast } from '../lib/toast';
import { productKeys } from './use-products';

export const categoryKeys = {
  all: ['categories'] as const,
};

/**
 * The categories of the catalog.
 *
 * The list is public: the panel reads it to manage the categories and the
 * public catalog reads it to offer the filter.
 */
export function useCategories() {
  return useQuery({
    queryKey: categoryKeys.all,
    queryFn: listCategories,
    staleTime: 15_000,
  });
}

/**
 * Adds a category to the catalog.
 *
 * It is also the quick way of the form of a product: the category is
 * created and the product is published in it.
 */
export function useCreateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateCategoryInput) => createCategory(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: categoryKeys.all });
      toast.success('Categoría creada');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos crear la categoría' });
    },
  });
}

/** Changes a category: its name and its place in the catalog. */
export function useUpdateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateCategoryInput }) =>
      updateCategory(id, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: categoryKeys.all });
      // The name of a category is what the products show.
      void qc.invalidateQueries({ queryKey: productKeys.all });
      toast.success('Categoría actualizada');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos actualizar la categoría' });
    },
  });
}

/**
 * Removes a category.
 *
 * The products that were in it are not deleted: they are left without a
 * category, which is a state every product can be in.
 */
export function useDeleteCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteCategory(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: categoryKeys.all });
      void qc.invalidateQueries({ queryKey: productKeys.all });
      toast.success('Categoría eliminada');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos eliminar la categoría' });
    },
  });
}
