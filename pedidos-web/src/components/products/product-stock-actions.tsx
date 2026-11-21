import { Boxes, PackageCheck } from 'lucide-react';
import { useUpdateProductStock } from '@/hooks/use-products';
import type { PanelProduct } from '@/lib/products';
import { Button } from '@/components/ui/button';
import { ActionButton } from '@/components/records/action-button';

interface ProductStockActionsProps {
  product: PanelProduct;
  /**
   * In the table of the panel the action is an icon with a tooltip; in the
   * mobile card it keeps its label, because there is no hover on a phone.
   */
  iconOnly?: boolean;
}

/**
 * Turns the stock control of a product on or off.
 *
 * With the control on, the product is sold from its production batches and
 * the catalog says what is available; with it off, the product keeps being
 * sold as before, without stock.
 */
export function ProductStockActions({
  product,
  iconOnly = false,
}: ProductStockActionsProps) {
  const updateStock = useUpdateProductStock();
  const isThisPending =
    updateStock.isPending && updateStock.variables?.id === product.id;

  const label = product.stockTracked
    ? 'Quitar control de stock'
    : 'Controlar stock';
  const Icon = product.stockTracked ? PackageCheck : Boxes;
  const toggle = () =>
    updateStock.mutate({
      id: product.id,
      stockTracked: !product.stockTracked,
    });

  if (iconOnly) {
    return (
      <ActionButton
        label={label}
        icon={Icon}
        disabled={isThisPending}
        onClick={toggle}
      />
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={isThisPending}
      onClick={toggle}
    >
      <Icon aria-hidden="true" />
      {label}
    </Button>
  );
}
