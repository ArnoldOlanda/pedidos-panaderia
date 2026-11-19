import { Boxes, PackageCheck } from 'lucide-react';
import { useUpdateProductStock } from '@/hooks/use-update-product-stock';
import type { PanelProduct } from '@/lib/products';
import { Button } from '@/components/ui/button';

interface ProductStockActionsProps {
  product: PanelProduct;
}

/**
 * Turns the stock control of a product on or off.
 *
 * With the control on, the product is sold from its production batches and
 * the catalog says what is available; with it off, the product keeps being
 * sold as before, without stock.
 */
export function ProductStockActions({ product }: ProductStockActionsProps) {
  const updateStock = useUpdateProductStock();
  const isThisPending =
    updateStock.isPending && updateStock.variables?.id === product.id;

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={isThisPending}
      onClick={() =>
        updateStock.mutate({
          id: product.id,
          stockTracked: !product.stockTracked,
        })
      }
    >
      {product.stockTracked ? (
        <PackageCheck aria-hidden="true" />
      ) : (
        <Boxes aria-hidden="true" />
      )}
      {product.stockTracked ? 'Quitar control de stock' : 'Controlar stock'}
    </Button>
  );
}
