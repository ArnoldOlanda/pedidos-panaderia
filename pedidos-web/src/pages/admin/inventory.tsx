import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ClipboardCheck,
  PackageSearch,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../store/auth';
import { usePermissions } from '../../hooks/use-permissions';
import {
  inventoryKeys,
  useCreateCount,
  useCreateWaste,
  useInventory,
  useSetMinStock,
} from '../../hooks/use-inventory';
import { useCreatePurchase } from '../../hooks/use-purchases';
import { toApiError } from '../../lib/api';
import { formatDate, formatPrecisePrice, formatPrice } from '../../lib/format';
import { formatQuantity, INGREDIENT_UNIT_LABELS } from '../../lib/ingredients';
import type {
  InventoryItem,
  PurchaseSuggestionLine,
} from '../../lib/inventory';
import type { CreatePurchaseInput } from '../../lib/purchases';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ResponsiveRecordList } from '@/components/records/responsive-record-list';
import type { RecordColumn } from '@/components/records/responsive-record-list';
import { CountDialog } from '@/components/inventory/count-dialog';
import { MinStockEditor } from '@/components/inventory/min-stock-editor';
import { MovementsList } from '@/components/inventory/movements-list';
import {
  WasteDialog,
  wasteErrorMessage,
} from '@/components/inventory/waste-dialog';
import {
  PurchaseFormDialog,
  type InitialPurchaseLine,
} from '@/components/purchases/purchase-form-dialog';

/**
 * The message of a refusal, as the person reads it.
 *
 * The message of the server comes first: it says why the purchase could not
 * be registered.
 */
function writeErrorMessage(err: unknown, fallback: string): string {
  const apiErr = toApiError(err);
  if (apiErr.message && apiErr.message.trim()) return apiErr.message;
  return fallback;
}

/**
 * The stock of an ingredient, the way the panel reads it: "3 kg (3000 g)".
 *
 * The purchase unit comes first, because that is how the business thinks,
 * and the usage unit follows when it is a different one.
 */
function stockLabel(item: InventoryItem): string {
  const purchase = `${formatQuantity(item.stockInPurchaseUnits)} ${INGREDIENT_UNIT_LABELS[item.purchaseUnit]}`;
  if (item.conversionFactor === 1) return purchase;
  return `${purchase} (${formatQuantity(item.stock)} ${INGREDIENT_UNIT_LABELS[item.usageUnit]})`;
}

/**
 * The minimum of an ingredient, the way the panel reads it.
 */
function minStockLabel(item: InventoryItem): string {
  if (item.minStock <= 0) return 'Sin mínimo';
  const factor = item.conversionFactor || 1;
  return `${formatQuantity(item.minStock / factor)} ${INGREDIENT_UNIT_LABELS[item.purchaseUnit]}`;
}

/**
 * The screen of the inventory of the business.
 *
 * It answers the three questions of the day: how much of each ingredient is
 * left, how much that is worth, and what has to be bought. The team reads
 * it; the minimum of each ingredient is the owner's number.
 */
export function AdminInventoryPage() {
  const user = useAuth((s) => s.user);
  const { canManageCatalog, canManageInventory } = usePermissions();
  const inventoryQuery = useInventory();
  const setMinStock = useSetMinStock();
  const createPurchase = useCreatePurchase();
  const createWaste = useCreateWaste();
  const createCount = useCreateCount();
  const queryClient = useQueryClient();

  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [wasteOpen, setWasteOpen] = useState(false);
  const [wasteError, setWasteError] = useState<string | null>(null);
  const [countOpen, setCountOpen] = useState(false);
  const [countError, setCountError] = useState<string | null>(null);

  const view = inventoryQuery.data;
  const items = view?.items ?? [];
  const suggestion = view?.purchaseSuggestion ?? [];

  // The error of a write belongs to the dialog that is open: it is cleared
  // whenever the dialog opens, so a stale message does not render above
  // empty fields.
  useEffect(() => {
    setPurchaseError(null);
  }, [purchaseOpen]);

  useEffect(() => {
    setWasteError(null);
  }, [wasteOpen]);

  useEffect(() => {
    setCountError(null);
  }, [countOpen]);

  // The items by id: the suggestion carries the stock in usage units and the
  // item carries the factor, so the screen can say it in purchase units too.
  const itemsById = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
  );

  // The stock of today of a line of the suggestion, the way the panel reads
  // it: "5 kg (5,000 g)".
  const suggestionStockLabel = (line: PurchaseSuggestionLine): string => {
    const item = itemsById.get(line.ingredientId);
    if (!item) return formatQuantity(line.currentStock);
    const factor = item.conversionFactor || 1;
    const purchase = `${formatQuantity(line.currentStock / factor)} ${INGREDIENT_UNIT_LABELS[line.purchaseUnit]}`;
    if (factor === 1) return purchase;
    return `${purchase} (${formatQuantity(line.currentStock)} ${INGREDIENT_UNIT_LABELS[item.usageUnit]})`;
  };

  // The lines the purchase opens with: what the inventory says is missing,
  // in purchase units, at the last price paid.
  const initialLines = useMemo<InitialPurchaseLine[]>(
    () =>
      suggestion.map((line) => ({
        ingredientId: line.ingredientId,
        quantity: formatQuantity(line.quantity),
        unitPrice: formatQuantity(line.unitPrice),
      })),
    [suggestion],
  );

  // The inventory is the work of the team: the buyer stays out, and the
  // screen says so instead of showing an empty list.
  if (user && !canManageCatalog) {
    return (
      <Card className="text-muted-foreground">
        <CardContent className="space-y-3">
          {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
          <h1 className="font-heading text-2xl font-semibold text-foreground">
            Inventario
          </h1>
          <p className="text-sm">
            Esta sección es solo para el equipo del negocio.
          </p>
          <Link
            to="/catalog"
            className="inline-block text-sm font-medium text-primary hover:underline"
          >
            Volver al catálogo →
          </Link>
        </CardContent>
      </Card>
    );
  }

  const handleCreatePurchase = (input: CreatePurchaseInput) => {
    setPurchaseError(null);
    createPurchase.mutate(input, {
      onSuccess: () => {
        setPurchaseOpen(false);
        // The purchase moved the stock of the ingredients it carried: the
        // inventory on screen is stale until it is read again.
        void queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
      },
      onError: (err) =>
        setPurchaseError(
          writeErrorMessage(err, 'No pudimos registrar la compra'),
        ),
    });
  };

  const handleCreateWaste = (input: {
    ingredientId: string;
    quantity: number;
    reason: string;
    notes?: string;
  }) => {
    setWasteError(null);
    createWaste.mutate(input, {
      onSuccess: () => setWasteOpen(false),
      onError: (err) => setWasteError(wasteErrorMessage(err)),
    });
  };

  const handleCreateCount = (input: {
    notes?: string;
    lines: { ingredientId: string; countedQuantity: number }[];
  }) => {
    setCountError(null);
    createCount.mutate(input, {
      onSuccess: () => setCountOpen(false),
      onError: (err) =>
        setCountError(
          writeErrorMessage(err, 'No pudimos registrar el conteo'),
        ),
    });
  };

  const columns: RecordColumn<InventoryItem>[] = [
    {
      key: 'name',
      header: 'Insumo',
      className: 'text-foreground',
      render: (item) => (
        <span className="flex items-center gap-1">
          {item.name}
          {/* The alert lives in the table too: the one of the screen is not
              the only one that has to say that the stock is short. */}
          {item.isBelowMinimum && (
            <AlertTriangle
              aria-hidden="true"
              className="size-4 text-destructive"
            />
          )}
        </span>
      ),
    },
    {
      key: 'stock',
      header: 'Stock',
      render: (item) => (
        <span className={item.isBelowMinimum ? 'text-destructive' : undefined}>
          {stockLabel(item)}
        </span>
      ),
    },
    {
      key: 'minStock',
      header: 'Mínimo',
      className: 'text-muted-foreground',
      render: (item) => minStockLabel(item),
    },
    {
      key: 'suggestedMinStock',
      header: 'Mínimo sugerido',
      className: 'text-muted-foreground',
      render: (item) =>
        item.suggestedMinStock > 0
          ? `${formatQuantity(item.suggestedMinStock / (item.conversionFactor || 1))} ${INGREDIENT_UNIT_LABELS[item.purchaseUnit]}`
          : '—',
    },
    {
      key: 'unitValue',
      header: 'Valor (último pagado)',
      // The value of one ingredient can be a fraction of a sol: the precise
      // formatter shows it instead of rounding it to S/ 0.00.
      render: (item) => formatPrecisePrice(item.unitValue),
    },
    {
      key: 'fifoValue',
      header: 'Valor (FIFO)',
      className: 'text-muted-foreground',
      render: (item) => formatPrecisePrice(item.fifoValue),
    },
    {
      key: 'lastPurchasedAt',
      header: 'Última compra',
      className: 'text-muted-foreground',
      render: (item) => formatDate(item.lastPurchasedAt),
    },
  ];

  // The minimum is the owner's number: the employee reads the inventory, but
  // the API would refuse the write anyway.
  if (canManageInventory) {
    columns.push({
      key: 'minStockEditor',
      header: 'Ajustar mínimo',
      headerClassName: 'text-right',
      render: (item) => (
        <MinStockEditor
          item={item}
          isSaving={
            setMinStock.isPending && setMinStock.variables?.id === item.id
          }
          onSave={(minStock) => setMinStock.mutate({ id: item.id, minStock })}
        />
      ),
    });
  }

  const suggestionColumns: RecordColumn<PurchaseSuggestionLine>[] = [
    {
      key: 'name',
      header: 'Insumo',
      className: 'text-foreground',
      render: (line) => line.ingredientName,
    },
    {
      key: 'quantity',
      header: 'Cantidad',
      render: (line) =>
        `${formatQuantity(line.quantity)} ${INGREDIENT_UNIT_LABELS[line.purchaseUnit]}`,
    },
    {
      key: 'unitPrice',
      header: 'Precio por unidad',
      render: (line) => formatPrice(line.unitPrice),
    },
    {
      key: 'currentStock',
      header: 'Stock actual',
      className: 'text-muted-foreground',
      render: (line) => suggestionStockLabel(line),
    },
  ];

  return (
    <section className="space-y-6">
      <header className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
          <h1 className="font-heading text-2xl font-semibold">Inventario</h1>
          <p className="text-sm text-muted-foreground">
            Lo que queda de cada insumo, lo que vale y lo que hay que comprar
          </p>
        </div>
        {canManageInventory && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setWasteError(null);
                setWasteOpen(true);
              }}
            >
              <Trash2 aria-hidden="true" />
              Registrar merma
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setCountError(null);
                setCountOpen(true);
              }}
            >
              <ClipboardCheck aria-hidden="true" />
              Conteo físico
            </Button>
          </div>
        )}
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="space-y-1">
            <p className="text-sm text-muted-foreground">Valor del inventario</p>
            <p className="font-heading text-2xl font-semibold">
              {view ? formatPrice(view.totalFifoValue) : '—'}
            </p>
            <p className="text-xs text-muted-foreground">
              Valuado a FIFO: lo que el stock realmente costó
            </p>
            {view && (
              <p className="text-xs text-muted-foreground">
                {`A último pagado: ${formatPrice(view.totalValue)}`}
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-1">
            <p className="text-sm text-muted-foreground">Insumos por debajo del mínimo</p>
            <p className="font-heading text-2xl font-semibold">
              {view ? `${view.lowStockCount}` : '—'}
            </p>
            <p className="text-xs text-muted-foreground">
              De {items.length} insumos del negocio
            </p>
          </CardContent>
        </Card>
      </div>

      <section className="space-y-3">
        {/* A real h2: the heading of the list of what to buy. */}
        <h2 className="font-heading text-lg font-semibold">Qué hay que comprar</h2>

        {suggestion.length === 0 && !inventoryQuery.isLoading && !inventoryQuery.isError && (
          <Card className="text-muted-foreground">
            <CardContent className="space-y-1">
              <p>Nada que comprar por ahora.</p>
              <p>
                Cuando un insumo baje de su mínimo, aparecerá aquí con la
                cantidad que falta.
              </p>
            </CardContent>
          </Card>
        )}

        {suggestion.length > 0 && (
          <>
            <ResponsiveRecordList
              records={suggestion}
              columns={suggestionColumns}
              getRowKey={(line) => line.ingredientId}
              renderCard={(line) => (
                <article>
                  <Card>
                    <CardContent className="space-y-2">
                      <p className="font-medium text-foreground">
                        {line.ingredientName}
                      </p>
                      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                        <dt className="text-muted-foreground">Cantidad</dt>
                        <dd>{`${formatQuantity(line.quantity)} ${INGREDIENT_UNIT_LABELS[line.purchaseUnit]}`}</dd>
                        <dt className="text-muted-foreground">Precio por unidad</dt>
                        <dd>{formatPrice(line.unitPrice)}</dd>
                        <dt className="text-muted-foreground">Stock actual</dt>
                        <dd>{suggestionStockLabel(line)}</dd>
                      </dl>
                    </CardContent>
                  </Card>
                </article>
              )}
            />
            <div className="flex justify-end">
              <Button
                type="button"
                onClick={() => setPurchaseOpen(true)}
                disabled={createPurchase.isPending}
              >
                <ShoppingCart aria-hidden="true" />
                Registrar compra de lo que falta
              </Button>
            </div>
          </>
        )}
      </section>

      <section className="space-y-3">
        {/* A real h2: the heading of the list of the ingredients. */}
        <h2 className="font-heading text-lg font-semibold">Insumos</h2>

        {/* role=status rather than aria-live on the skeleton: a live region has to
            pre-exist and announce its own content change, not the decorative bars. */}
        <span role="status" className="sr-only">
          {inventoryQuery.isLoading ? 'Cargando inventario' : ''}
        </span>

        {inventoryQuery.isLoading && (
          <div aria-hidden="true">
            <Card>
              <CardContent className="space-y-3">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
              </CardContent>
            </Card>
          </div>
        )}

        {!inventoryQuery.isLoading && inventoryQuery.isError && (
          <Alert variant="destructive">
            <AlertTitle>No pudimos cargar el inventario</AlertTitle>
            <AlertDescription>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  void inventoryQuery.refetch();
                }}
              >
                Reintentar
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {!inventoryQuery.isLoading &&
          !inventoryQuery.isError &&
          items.length === 0 && (
            <Card className="text-muted-foreground">
              <CardContent className="space-y-1">
                <p>Todavía no hay insumos en el catálogo.</p>
                <p>Registra los insumos del negocio para ver su stock aquí.</p>
              </CardContent>
            </Card>
          )}

        {!inventoryQuery.isLoading &&
          !inventoryQuery.isError &&
          items.length > 0 && (
            <ResponsiveRecordList
              records={items}
              columns={columns}
              getRowKey={(item) => item.id}
              renderCard={(item) => (
                <article>
                  <Card>
                    <CardContent className="space-y-3">
                      <div className="space-y-1">
                        <p className="font-medium text-foreground">
                          {item.name}
                        </p>
                        {item.isBelowMinimum && (
                          <p className="flex items-center gap-1 text-sm text-destructive">
                            <AlertTriangle aria-hidden="true" className="size-4" />
                            Está por debajo del mínimo
                          </p>
                        )}
                      </div>
                      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                        <dt className="text-muted-foreground">Stock</dt>
                        <dd>{stockLabel(item)}</dd>
                        <dt className="text-muted-foreground">Mínimo</dt>
                        <dd>{minStockLabel(item)}</dd>
                        <dt className="text-muted-foreground">Valor</dt>
                        <dd>{formatPrice(item.unitValue)}</dd>
                        <dt className="text-muted-foreground">Última compra</dt>
                        <dd>{formatDate(item.lastPurchasedAt)}</dd>
                      </dl>
                      {canManageInventory && (
                        <MinStockEditor
                          item={item}
                          isSaving={
                            setMinStock.isPending &&
                            setMinStock.variables?.id === item.id
                          }
                          onSave={(minStock) =>
                            setMinStock.mutate({ id: item.id, minStock })
                          }
                        />
                      )}
                    </CardContent>
                  </Card>
                </article>
              )}
            />
          )}
      </section>

      {suggestion.length === 0 && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <PackageSearch aria-hidden="true" className="size-4" />
          Sin alertas de stock: ningún insumo está por debajo de su mínimo.
        </p>
      )}

      <section className="space-y-3">
        {/* A real h2: the heading of the history of the stock. */}
        <h2 className="font-heading text-lg font-semibold">Movimientos</h2>
        <MovementsList items={items} />
      </section>

      <PurchaseFormDialog
        open={purchaseOpen}
        onOpenChange={setPurchaseOpen}
        isSubmitting={createPurchase.isPending}
        serverError={purchaseError}
        initialLines={initialLines}
        onSubmit={handleCreatePurchase}
      />

      <WasteDialog
        open={wasteOpen}
        onOpenChange={setWasteOpen}
        items={items}
        isSubmitting={createWaste.isPending}
        serverError={wasteError}
        onSubmit={handleCreateWaste}
      />

      <CountDialog
        open={countOpen}
        onOpenChange={setCountOpen}
        items={items}
        isSubmitting={createCount.isPending}
        serverError={countError}
        onSubmit={handleCreateCount}
      />
    </section>
  );
}
