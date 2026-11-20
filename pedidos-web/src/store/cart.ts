import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * The limits of the cart.
 *
 * They are the ones of the backend (`CreateOrderDto`): the cart never holds
 * more than the server would accept, so the checkout does not fail by the
 * limits.
 */
export const MAX_UNITS_PER_PRODUCT = 10;
export const MAX_PRODUCTS_IN_CART = 20;

/**
 * A line of the cart.
 *
 * It holds **only** the id of the product and the quantity: the name and the
 * price come from the catalog, the same source the product page reads, so the
 * cart never shows a price that is already old.
 */
export interface CartItem {
  productId: string;
  quantity: number;
}

export interface CartState {
  /** The lines of the cart, in the order they were added. */
  items: CartItem[];
  /** Adds a product to the cart, summing the quantity when it is already there. */
  addItem: (productId: string, quantity?: number) => void;
  /** Changes the quantity of a line. */
  setQuantity: (productId: string, quantity: number) => void;
  /** Takes a line out of the cart. */
  removeItem: (productId: string) => void;
  /** Empties the cart. */
  clear: () => void;
}

/** Keeps a quantity inside the limits of the backend. */
function clampQuantity(quantity: number): number {
  if (!Number.isFinite(quantity)) return 1;
  return Math.min(MAX_UNITS_PER_PRODUCT, Math.max(1, Math.trunc(quantity)));
}

/**
 * Cleans what comes from the storage.
 *
 * The cart is written by the browser, and the browser can hold anything: a
 * cart saved by an older version, or edited by hand. The lines that do not
 * make sense are dropped and the ones that do are brought back inside the
 * limits.
 */
function sanitize(items: unknown): CartItem[] {
  if (!Array.isArray(items)) return [];
  const result: CartItem[] = [];
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const { productId, quantity } = raw as Partial<CartItem>;
    if (typeof productId !== 'string' || productId.length === 0) continue;
    if (result.length >= MAX_PRODUCTS_IN_CART) break;
    const existing = result.find((item) => item.productId === productId);
    if (existing) {
      existing.quantity = clampQuantity(
        existing.quantity + clampQuantity(quantity ?? 1),
      );
      continue;
    }
    result.push({ productId, quantity: clampQuantity(quantity ?? 1) });
  }
  return result;
}

/**
 * The cart of the buyer.
 *
 * It lives in the browser (`localStorage`): the cart is state of the session
 * of the buyer, not a table of the backend. The server validates and charges
 * the cart at the checkout.
 */
export const useCart = create<CartState>()(
  persist(
    (set) => ({
      items: [],

      addItem: (productId, quantity = 1) =>
        set((state) => {
          const amount = clampQuantity(quantity);
          const existing = state.items.find((item) => item.productId === productId);
          if (!existing) {
            // A new product that does not fit: the cart stays as it is and
            // the backend would have rejected it anyway.
            if (state.items.length >= MAX_PRODUCTS_IN_CART) return {};
            return { items: [...state.items, { productId, quantity: amount }] };
          }
          return {
            items: state.items.map((item) =>
              item.productId === productId
                ? { ...item, quantity: clampQuantity(item.quantity + amount) }
                : item,
            ),
          };
        }),

      setQuantity: (productId, quantity) =>
        set((state) => {
          if (!state.items.some((item) => item.productId === productId)) return {};
          const amount = clampQuantity(quantity);
          return {
            items: state.items.map((item) =>
              item.productId === productId ? { ...item, quantity: amount } : item,
            ),
          };
        }),

      removeItem: (productId) =>
        set((state) => ({
          items: state.items.filter((item) => item.productId !== productId),
        })),

      clear: () => set({ items: [] }),
    }),
    {
      name: 'pedidos-cart',
      storage: createJSONStorage(() => localStorage),
      // Only the lines are persisted: the actions are rebuilt from the
      // initial state when the cart is read back.
      partialize: (state) => ({ items: state.items }),
      merge: (persisted, current) => ({
        ...current,
        items: sanitize((persisted as { items?: unknown } | undefined)?.items),
      }),
    },
  ),
);
