import { X } from 'lucide-react';
import { useIngredients } from '@/hooks/use-ingredients';
import { formatDate, formatPrice } from '@/lib/format';
import { formatQuantity, INGREDIENT_UNIT_LABELS } from '@/lib/ingredients';
import type { PurchaseOrderView } from '@/lib/purchases';
import { FormDialog } from '@/components/records/form-dialog';
import { ResponsiveRecordList } from '@/components/records/responsive-record-list';
import type { RecordColumn } from '@/components/records/responsive-record-list';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

interface PurchaseDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The purchase being seen, or null when there is none. */
  purchase: PurchaseOrderView | null;
}

/**
 * The document of a purchase: its lines, its total and who registered it.
 *
 * The lines speak in the purchase unit of their ingredient ("3 kg at
 * S/ 6.50 el kg"), because that is how the business bought and paid.
 */
export function PurchaseDetailDialog({
  open,
  onOpenChange,
  purchase,
}: PurchaseDetailDialogProps) {
  const ingredientsQuery = useIngredients();
  const ingredients = ingredientsQuery.data ?? [];

  const unitLabel = (ingredientId: string): string => {
    const ingredient = ingredients.find((item) => item.id === ingredientId);
    if (!ingredient) return '';
    return INGREDIENT_UNIT_LABELS[ingredient.purchaseUnit];
  };

  const lines = purchase?.lines ?? [];

  const columns: RecordColumn<PurchaseOrderView['lines'][number]>[] = [
    {
      key: 'ingredient',
      header: 'Insumo',
      className: 'text-foreground',
      render: (line) => line.ingredientName,
    },
    {
      key: 'quantity',
      header: 'Cantidad',
      render: (line) => {
        const unit = unitLabel(line.ingredientId);
        const quantity = formatQuantity(line.purchaseQuantity);
        return unit ? `${quantity} ${unit}` : quantity;
      },
    },
    {
      key: 'unitPrice',
      header: 'Precio',
      className: 'text-muted-foreground',
      render: (line) => {
        const unit = unitLabel(line.ingredientId);
        const price = formatPrice(line.purchaseUnitPrice);
        return unit ? `${price} / ${unit}` : price;
      },
    },
    {
      key: 'total',
      header: 'Subtotal',
      render: (line) => formatPrice(line.lineTotal),
    },
  ];

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Detalle de la compra"
      description={
        purchase
          ? `${formatDate(purchase.purchasedAt)} · ${
              purchase.supplierName ?? 'Sin proveedor'
            }`
          : undefined
      }
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            <X aria-hidden="true" />
            Cerrar
          </Button>
        </div>
      }
    >
      {purchase && (
        <div className="space-y-4">
          {purchase.notes && (
            <p className="text-sm text-muted-foreground">{purchase.notes}</p>
          )}

          {lines.length === 0 ? (
            <Card className="text-muted-foreground">
              <CardContent>
                <p>Esta compra no tiene líneas registradas.</p>
              </CardContent>
            </Card>
          ) : (
            <ResponsiveRecordList
              records={lines}
              columns={columns}
              getRowKey={(line) => line.id}
              renderCard={(line) => (
                <Card>
                  <CardContent className="space-y-1">
                    <p className="font-medium">{line.ingredientName}</p>
                    <p className="text-sm text-muted-foreground">
                      {`${formatQuantity(line.purchaseQuantity)} ${
                        unitLabel(line.ingredientId) || ''
                      } · ${formatPrice(line.purchaseUnitPrice)}`}
                    </p>
                    <p className="text-sm">{formatPrice(line.lineTotal)}</p>
                  </CardContent>
                </Card>
              )}
            />
          )}

          <div className="flex items-center justify-between border-t border-border pt-4">
            <div className="space-y-1">
              <p className="font-medium">Total</p>
              <p className="text-xs text-muted-foreground">
                {`Registró ${purchase.createdByName}`}
              </p>
            </div>
            <p className="font-heading text-xl font-semibold">
              {formatPrice(purchase.total)}
            </p>
          </div>
        </div>
      )}
    </FormDialog>
  );
}
