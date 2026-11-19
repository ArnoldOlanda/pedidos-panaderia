import { useEffect, useId, useState, type FormEvent } from 'react';
import { PackagePlus, X } from 'lucide-react';
import { useCreatePurchase } from '../../hooks/use-create-purchase';
import { useIngredientPurchases } from '../../hooks/use-ingredient-purchases';
import { toApiError } from '../../lib/api';
import { formatDate, formatPrice } from '../../lib/format';
import { formatQuantity, INGREDIENT_UNIT_LABELS } from '../../lib/ingredients';
import type {
  CreatePurchaseInput,
  Ingredient,
  IngredientPurchase,
} from '../../lib/ingredients';
import { ResponsiveRecordList } from '@/components/records/responsive-record-list';
import type { RecordColumn } from '@/components/records/responsive-record-list';
import { FormDialog } from '@/components/records/form-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { IngredientPurchaseCard } from './ingredient-purchase-card';

interface IngredientPurchasesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The ingredient whose purchases are being seen, or null when there is none. */
  ingredient: Ingredient | null;
}

/**
 * The purchases of an ingredient and the form that registers a new one.
 *
 * The purchase is what the business paid: the form asks for the quantity
 * and the price in the **purchase unit** of the ingredient ("3 kg at S/ 6.50
 * the kg"), because that is how the business thinks. The backend converts
 * them to usage units and answers with the purchase in both units.
 */
export function IngredientPurchasesDialog({
  open,
  onOpenChange,
  ingredient,
}: IngredientPurchasesDialogProps) {
  const formId = useId();
  const ingredientId = ingredient?.id;

  const purchasesQuery = useIngredientPurchases(open ? ingredientId : undefined);
  const createPurchase = useCreatePurchase();

  const [quantity, setQuantity] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [purchasedAt, setPurchasedAt] = useState('');
  const [supplier, setSupplier] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  // Every open starts from an empty form: the purchase that was registered
  // for another ingredient must not leak into this one.
  useEffect(() => {
    if (!open) return;
    setQuantity('');
    setUnitPrice('');
    setPurchasedAt('');
    setSupplier('');
    setValidationError(null);
  }, [open, ingredientId]);

  const purchases = purchasesQuery.data ?? [];
  const purchaseUnitLabel = ingredient
    ? INGREDIENT_UNIT_LABELS[ingredient.purchaseUnit]
    : '';
  const stockTracked = ingredient?.stockTracked ?? false;

  const createError = createPurchase.error
    ? toApiError(createPurchase.error).message || 'No pudimos registrar la compra'
    : null;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError(null);
    if (!ingredientId) return;

    const amount = Number(quantity);
    if (!Number.isFinite(amount) || amount <= 0) {
      setValidationError('La cantidad debe ser un número mayor que 0');
      return;
    }
    const price = Number(unitPrice);
    if (!Number.isFinite(price) || price < 0) {
      setValidationError('El precio debe ser un número igual o mayor que 0');
      return;
    }

    const input: CreatePurchaseInput = {
      quantity: amount,
      unitPrice: price,
      purchasedAt: purchasedAt ? toIsoStartOfDay(purchasedAt) : undefined,
      supplier: supplier.trim() ? supplier.trim() : undefined,
    };

    createPurchase.mutate(
      { ingredientId, input },
      {
        onSuccess: () => {
          setQuantity('');
          setUnitPrice('');
          setPurchasedAt('');
          setSupplier('');
        },
      },
    );
  };

  const columns: RecordColumn<IngredientPurchase>[] = [
    {
      key: 'purchasedAt',
      header: 'Fecha',
      className: 'text-muted-foreground',
      render: (purchase) => formatDate(purchase.purchasedAt),
    },
    {
      key: 'supplier',
      header: 'Proveedor',
      render: (purchase) => purchase.supplier ?? '—',
    },
    {
      key: 'quantity',
      header: 'Cantidad',
      render: (purchase) =>
        `${formatQuantity(purchase.purchaseQuantity)} ${purchaseUnitLabel}`,
    },
    {
      key: 'unitPrice',
      header: 'Precio',
      className: 'text-muted-foreground',
      render: (purchase) =>
        `${formatPrice(purchase.purchaseUnitPrice)} / ${purchaseUnitLabel}`,
    },
    {
      key: 'total',
      header: 'Total',
      render: (purchase) =>
        formatPrice(purchase.purchaseQuantity * purchase.purchaseUnitPrice),
    },
  ];

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={ingredient ? `Compras de ${ingredient.name}` : 'Compras'}
      description="Cada compra es lo que el negocio pagó por el insumo. La más reciente va primero."
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={createPurchase.isPending}
          >
            <X aria-hidden="true" />
            Cerrar
          </Button>
          <Button
            type="submit"
            form={formId}
            disabled={createPurchase.isPending || !ingredientId}
          >
            <PackagePlus aria-hidden="true" />
            {createPurchase.isPending ? 'Registrando…' : 'Registrar compra'}
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <section className="space-y-3">
          {/* A real h2: the dialog title is the heading of the ingredient,
              this one is the heading of its purchases. */}
          <h2 className="font-heading text-lg font-semibold">Compras</h2>

          {/* role=status rather than aria-live on the skeleton: a live region
              has to pre-exist and announce its own content change. */}
          <span role="status" className="sr-only">
            {purchasesQuery.isLoading ? 'Cargando compras' : ''}
          </span>

          {purchasesQuery.isLoading && (
            <div aria-hidden="true" className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          )}

          {!purchasesQuery.isLoading && purchasesQuery.isError && (
            <Alert variant="destructive">
              <AlertTitle>No pudimos cargar las compras</AlertTitle>
              <AlertDescription>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    void purchasesQuery.refetch();
                  }}
                >
                  Reintentar
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {!purchasesQuery.isLoading &&
            !purchasesQuery.isError &&
            purchases.length === 0 && (
              <Card className="text-muted-foreground">
                <CardContent>
                  <p>Todavía no hay compras registradas para este insumo.</p>
                </CardContent>
              </Card>
            )}

          {!purchasesQuery.isLoading &&
            !purchasesQuery.isError &&
            purchases.length > 0 && (
              <ResponsiveRecordList
                records={purchases}
                columns={columns}
                getRowKey={(purchase) => purchase.id}
                renderCard={(purchase) => (
                  <IngredientPurchaseCard
                    purchase={purchase}
                    purchaseUnitLabel={purchaseUnitLabel}
                  />
                )}
              />
            )}
        </section>
        <section className="space-y-3">
          {/* A real h2: the heading of the form that registers a purchase. */}
          <h2 className="font-heading text-lg font-semibold">Registrar compra</h2>

          {!stockTracked && (
            <Alert>
              <AlertTitle>El control de stock está apagado</AlertTitle>
              <AlertDescription>
                La compra se guarda y actualiza el precio del insumo, pero el
                stock no se contará hasta que actives el control de stock.
              </AlertDescription>
            </Alert>
          )}

          <form id={formId} onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="purchase-quantity">
                  {`Cantidad (${purchaseUnitLabel})`}
                </Label>
                <Input
                  id="purchase-quantity"
                  type="number"
                  step="0.001"
                  min="0.001"
                  inputMode="decimal"
                  placeholder="3"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  {`Por ejemplo: 3 ${purchaseUnitLabel}`}
                </p>
              </div>

              <div className="space-y-1">
                <Label htmlFor="purchase-unit-price">
                  {`Precio por ${purchaseUnitLabel}`}
                </Label>
                <Input
                  id="purchase-unit-price"
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  placeholder="6.50"
                  required
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  {`Lo que costó una unidad: S/ 6.50 por ${purchaseUnitLabel}`}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="purchase-purchased-at">
                  Fecha de compra (opcional)
                </Label>
                <Input
                  id="purchase-purchased-at"
                  type="date"
                  value={purchasedAt}
                  onChange={(e) => setPurchasedAt(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="purchase-supplier">Proveedor (opcional)</Label>
                <Input
                  id="purchase-supplier"
                  type="text"
                  maxLength={150}
                  placeholder="Molinos del Sur"
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                />
              </div>
            </div>

            {validationError && (
              <p className="text-sm text-destructive" role="alert">
                {validationError}
              </p>
            )}

            {createError && (
              <p className="text-sm text-destructive" role="alert">
                {createError}
              </p>
            )}
          </form>
        </section>
      </div>
    </FormDialog>
  );
}

/**
 * A day of the calendar as an ISO instant.
 *
 * The date is taken at the local midnight, so the day that the person wrote
 * is the day that everybody reads back, whatever the timezone of the browser
 * is.
 */
function toIsoStartOfDay(day: string): string {
  return new Date(`${day}T00:00:00`).toISOString();
}
