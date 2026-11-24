import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createPurchase,
  createSupplier,
  deleteSupplier,
  getPurchase,
  listPurchases,
  listSuppliers,
  updateSupplier,
  type CreatePurchaseInput,
  type CreateSupplierInput,
  type PurchaseFilters,
  type UpdateSupplierInput,
} from '../lib/purchases';
import { ingredientKeys } from './use-ingredients';
import { productKeys } from './use-products';
import { toast } from '../lib/toast';

export const purchaseKeys = {
  all: ['purchases'] as const,
  list: (filters?: PurchaseFilters) =>
    ['purchases', 'list', filters ?? {}] as const,
  detail: (id: string | undefined) => ['purchases', 'detail', id] as const,
};

export const supplierKeys = {
  all: ['suppliers'] as const,
};

/**
 * The purchases of the business, from the most recent to the oldest.
 *
 * The screen of the panel reads them all; the filters are optional and only
 * the ones that are written reach the server.
 */
export function usePurchases(filters?: PurchaseFilters) {
  return useQuery({
    queryKey: purchaseKeys.list(filters),
    queryFn: () => listPurchases(filters),
    staleTime: 15_000,
  });
}

/** One purchase, with its lines. */
export function usePurchase(id: string | undefined) {
  return useQuery({
    queryKey: purchaseKeys.detail(id),
    queryFn: () => getPurchase(id as string),
    enabled: Boolean(id),
    staleTime: 15_000,
  });
}

/**
 * Registers a purchase with its lines.
 *
 * A purchase is not only a row of history: it writes the new price of the
 * ingredients it carries and the backend reprices the recipes that use them
 * and their products, so the catalogue and the panel tell the same story.
 */
export function useCreatePurchase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePurchaseInput) => createPurchase(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: purchaseKeys.all });
      // The purchase moves the price of the ingredients and, through the
      // recipes, the cost of the products.
      void qc.invalidateQueries({ queryKey: ingredientKeys.all });
      void qc.invalidateQueries({ queryKey: productKeys.all });
      toast.success('Compra registrada');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos registrar la compra' });
    },
  });
}

/**
 * The catalogue of the suppliers.
 *
 * It travels with the purchases: the form of a purchase offers the suppliers
 * that already exist, and the screen shows how much was spent in each one.
 */
export function useSuppliers() {
  return useQuery({
    queryKey: supplierKeys.all,
    queryFn: listSuppliers,
    staleTime: 15_000,
  });
}

/** Adds a supplier to the catalogue. */
export function useCreateSupplier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateSupplierInput) => createSupplier(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: supplierKeys.all });
      toast.success('Proveedor creado');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos crear el proveedor' });
    },
  });
}

/** Changes a supplier of the catalogue. */
export function useUpdateSupplier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateSupplierInput }) =>
      updateSupplier(id, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: supplierKeys.all });
      toast.success('Proveedor actualizado');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos actualizar el proveedor' });
    },
  });
}

/**
 * Removes a supplier of the catalogue.
 *
 * A supplier that has purchases is not removed: the server answers 409 and
 * the message of the server says why.
 */
export function useDeleteSupplier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteSupplier(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: supplierKeys.all });
      toast.success('Proveedor eliminado');
    },
    onError: (err) => {
      toast.error(err, { fallback: 'No pudimos eliminar el proveedor' });
    },
  });
}
