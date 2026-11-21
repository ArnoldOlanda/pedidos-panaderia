import { useCallback, useMemo } from 'react';
import { buildCartLines, cartTotal, type CartLine } from '../lib/cart';
import { toast } from '../lib/toast';
import type { Product } from '../lib/products';
import {
  MAX_PRODUCTS_IN_CART,
  MAX_UNITS_PER_PRODUCT,
  useCart,
  type CartItem,
} from '../store/cart';
import { useCatalogProducts } from './use-catalog-products';

/** The lines of the cart, as they are stored. */
export function useCartItems(): CartItem[] {
  return useCart((s) => s.items);
}

/**
 * The number of units of the cart.
 *
 * The selector derives the number from the state it receives, and not from
 * a `get()` of the store: a selector that reads the store behind zustand's
 * back can answer with a value that does not belong to the state that
 * triggered the render.
 */
export function useCartTotalUnits(): number {
  return useCart((s) => s.items.reduce((sum, item) => sum + item.quantity, 0));
}

/** The number of products (lines) of the cart. */
export function useCartProductCount(): number {
  return useCart((s) => s.items.length);
}

/**
 * The lines of the cart with the name and the price of the catalog.
 *
 * The catalog is the same source the product page reads: the cart never
 * shows a price that is already old.
 */
export function useCartLines(): {
  lines: CartLine[];
  total: number;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
} {
  const items = useCartItems();
  const { data, isLoading, isError, refetch } = useCatalogProducts();

  const lines = useMemo(
    () => buildCartLines(items, data ?? []),
    [items, data],
  );

  return {
    lines,
    total: useMemo(() => cartTotal(lines), [lines]),
    isLoading,
    isError,
    refetch: () => {
      void refetch();
    },
  };
}

/**
 * Adds a product to the cart and tells the buyer that it went in.
 *
 * The limits are the ones of the backend: the cart never holds more than the
 * server would accept.
 */
export function useAddToCart(): (product: Product, quantity: number) => void {
  const addItem = useCart((s) => s.addItem);
  const items = useCartItems();

  return useCallback(
    (product: Product, quantity: number) => {
      if (product.soldOut) {
        toast.warning('Este producto está agotado por ahora');
        return;
      }
      const existing = items.find((item) => item.productId === product.id);
      if (!existing && items.length >= MAX_PRODUCTS_IN_CART) {
        toast.warning(`El máximo es de ${MAX_PRODUCTS_IN_CART} productos por pedido`);
        return;
      }
      const amount = Math.max(1, Math.trunc(quantity));
      if ((existing?.quantity ?? 0) + amount > MAX_UNITS_PER_PRODUCT) {
        toast.warning(
          `El máximo es de ${MAX_UNITS_PER_PRODUCT} unidades por producto`,
        );
        return;
      }
      addItem(product.id, amount);
      toast.success(`${product.name} está en el carrito`);
    },
    [addItem, items],
  );
}
