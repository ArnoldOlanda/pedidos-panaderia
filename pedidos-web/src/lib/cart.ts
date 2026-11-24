import type { CartItem } from '../store/cart';
import type { Product } from './products';

/**
 * Why a line of the cart cannot be ordered.
 *
 * The cart keeps the id of the product and the quantity; the catalog says
 * whether the product is still there and whether it can be sold. A line can
 * fall out of the catalog (the business took it out of the menu) or can be
 * sold out: in both cases the backend would refuse the checkout.
 */
export const UNAVAILABLE_MISSING = 'Este producto ya no está en el catálogo';
export const UNAVAILABLE_SOLD_OUT = 'Este producto está agotado por ahora';

/**
 * A line of the cart with the name and the price of the catalog.
 *
 * The price is the one of the catalog of the moment: it orients the buyer,
 * but the price that is charged is the one the backend calculates at the
 * checkout.
 */
export interface CartLine {
  productId: string;
  quantity: number;
  /** The product of the catalog, or `null` when it is not in the menu anymore. */
  product: Product | null;
  /** Whether the line can be part of an order right now. */
  available: boolean;
  /** Why the line cannot be ordered, in plain Spanish. */
  unavailableReason: string | null;
  /** The subtotal with the price of the catalog, or `null` when the price is unknown. */
  subtotal: number | null;
}

/**
 * Joins the lines of the cart with the catalog.
 *
 * The catalog is the source of the name and the price: the cart does not
 * keep them, so it never shows a price that is already old.
 */
export function buildCartLines(
  items: CartItem[],
  products: Product[],
): CartLine[] {
  const byId = new Map(products.map((product) => [product.id, product]));
  return items.map((item) => {
    const product = byId.get(item.productId) ?? null;
    if (!product) {
      return {
        ...item,
        product: null,
        available: false,
        unavailableReason: UNAVAILABLE_MISSING,
        subtotal: null,
      };
    }
    const subtotal = product.price * item.quantity;
    if (product.soldOut) {
      return {
        ...item,
        product,
        available: false,
        unavailableReason: UNAVAILABLE_SOLD_OUT,
        subtotal,
      };
    }
    return {
      ...item,
      product,
      available: true,
      unavailableReason: null,
      subtotal,
    };
  });
}

/**
 * The total of the cart, with the prices of the catalog.
 *
 * It is an orientation: the price that is charged is the one the backend
 * calculates from the products of the day.
 */
export function cartTotal(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + (line.subtotal ?? 0), 0);
}
