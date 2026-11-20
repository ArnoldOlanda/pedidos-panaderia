import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createRecipe,
  deleteRecipe,
  getRecipe,
  listRecipes,
  updateRecipe,
  type CreateRecipeInput,
  type UpdateRecipeInput,
} from '../lib/recipes';
import { toast } from '../lib/toast';

export const recipeKeys = {
  all: ['recipes'] as const,
  detail: (id: string | undefined) => ['recipes', id] as const,
};

export function useRecipes() {
  return useQuery({
    queryKey: recipeKeys.all,
    queryFn: listRecipes,
    staleTime: 60_000,
  });
}

export function useRecipe(id: string | undefined) {
  return useQuery({
    queryKey: recipeKeys.detail(id),
    queryFn: () => getRecipe(id as string),
    enabled: Boolean(id),
    staleTime: 60_000,
  });
}

export function useCreateRecipe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateRecipeInput) => createRecipe(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: recipeKeys.all });
      toast.success('Receta creada');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos crear la receta' });
    },
  });
}

export function useUpdateRecipe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateRecipeInput }) =>
      updateRecipe(id, input),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({ queryKey: recipeKeys.all });
      void qc.invalidateQueries({ queryKey: recipeKeys.detail(variables.id) });
      toast.success('Receta actualizada');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos actualizar la receta' });
    },
  });
}

export function useDeleteRecipe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteRecipe(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: recipeKeys.all });
      toast.success('Receta eliminada');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos eliminar la receta' });
    },
  });
}
