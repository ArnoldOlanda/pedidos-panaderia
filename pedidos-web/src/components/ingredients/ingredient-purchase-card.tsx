import { formatDate, formatPrice } from '@/lib/format';
import { formatQuantity } from '@/lib/ingredients';
import type { IngredientPurchase } from '@/lib/ingredients';
import { Card, CardContent } from '@/components/ui/card';

interface IngredientPurchaseCardProps {
  purchase: IngredientPurchase;
  /** The unit the ingredient is bought in ("kg", "l", "unidad"). */
  purchaseUnitLabel: string;
}

/**
 * The mobile card of a purchase.
 *
 * It shows the same facts as the row of the table: when it was bought, who it
 * was bought from, how much and what it cost.
 */
export function IngredientPurchaseCard({
  purchase,
  purchaseUnitLabel,
}: IngredientPurchaseCardProps) {
  return (
    <article>
      <Card>
        <CardContent className="space-y-2">
          <p className="font-medium">
            {`${formatQuantity(purchase.purchaseQuantity)} ${purchaseUnitLabel}`}
          </p>
          <p className="text-sm text-muted-foreground">
            {`${formatDate(purchase.purchasedAt)} · ${purchase.supplier ?? 'Sin proveedor'}`}
          </p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Precio</dt>
            <dd>{`${formatPrice(purchase.purchaseUnitPrice)} / ${purchaseUnitLabel}`}</dd>
            <dt className="text-muted-foreground">Total</dt>
            <dd>{formatPrice(purchase.purchaseQuantity * purchase.purchaseUnitPrice)}</dd>
          </dl>
        </CardContent>
      </Card>
    </article>
  );
}
