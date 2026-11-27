import { formatDate, formatPrice } from '@/lib/format';
import type { SupplierView } from '@/lib/purchases';
import { Card, CardContent } from '@/components/ui/card';
import { SupplierActions } from './supplier-actions';

interface SupplierCardProps {
  supplier: SupplierView;
  onEdit: () => void;
  onDelete: () => void;
  isDeleting: boolean;
}

/**
 * The mobile representation of a supplier.
 *
 * It mirrors the card idiom of the other CRUD screens: the root `article`,
 * then the `Card`, then the `CardContent`. The name is a real `h3`, so it
 * nests under the `h2` of the section that lists the suppliers.
 */
export function SupplierCard({
  supplier,
  onEdit,
  onDelete,
  isDeleting,
}: SupplierCardProps) {
  return (
    <article>
      <Card>
        <CardContent className="space-y-3">
          <h3 className="font-heading text-lg font-semibold">
            {supplier.name}
          </h3>
          <p className="text-sm text-muted-foreground">
            {supplier.phone ?? 'Sin teléfono'}
          </p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Compras</dt>
            <dd>{`${supplier.purchasesCount}`}</dd>
            <dt className="text-muted-foreground">Gasto total</dt>
            <dd>{formatPrice(supplier.totalSpent)}</dd>
            <dt className="text-muted-foreground">Última compra</dt>
            <dd>{formatDate(supplier.lastPurchaseAt)}</dd>
          </dl>
          <SupplierActions
            supplier={supplier}
            onEdit={onEdit}
            onDelete={onDelete}
            isDeleting={isDeleting}
          />
        </CardContent>
      </Card>
    </article>
  );
}
