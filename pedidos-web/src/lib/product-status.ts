import type { ComponentProps } from 'react';
import { Badge } from '@/components/ui/badge';
import type { ProductVisibility } from './products';

/**
 * Where a product stands in the catalog, as the UI names it.
 *
 * The catalog is permanent: what changes is whether the product is offered
 * (`visible`), taken out of the menu (`hidden`) or offered but exhausted
 * (`soldOut`).
 */
export type ProductStatus = 'visible' | 'hidden' | 'soldOut';

/** The status of a product from its visibility. */
export function productStatus(visibility: ProductVisibility): ProductStatus {
  switch (visibility) {
    case 'HIDDEN':
      return 'hidden';
    case 'SOLD_OUT':
      return 'soldOut';
    case 'VISIBLE':
      return 'visible';
  }
}

// Token utilities instead of literal colours, mirroring order-status.ts: the
// primary variant for the offered state, the muted secondary one for the
// hidden one and the destructive one for the exhausted one. Keyed by
// ProductStatus so TypeScript enforces exhaustiveness. Shared by the vendor
// board table and its mobile card, which is why the state is derived here and
// not in each screen.
export const PRODUCT_STATUS_LABEL: Record<ProductStatus, string> = {
  visible: 'Visible',
  hidden: 'Oculto',
  soldOut: 'Agotado',
};

export const PRODUCT_STATUS_BADGE: Record<ProductStatus, ComponentProps<typeof Badge>> = {
  visible: { variant: 'default' },
  hidden: { variant: 'secondary' },
  soldOut: { variant: 'destructive' },
};
