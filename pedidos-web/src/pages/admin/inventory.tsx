import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ClipboardCheck,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../store/auth';
import { usePermissions } from '../../hooks/use-permissions';
import {
  useCreateCount,
  useCreateWaste,
  useInventory,
  useSetMinStock,
} from '../../hooks/use-inventory';
import { toApiError } from '../../lib/api';
import { formatDate, formatPrecisePrice } from '../../lib/format';
import { formatQuantity, INGREDIENT_UNIT_LABELS } from '../../lib/ingredients';
import type { InventoryItem } from '../../lib/inventory';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ResponsiveRecordList } from '@/components/records/responsive-record-list';
import type { RecordColumn } from '@/components/records/responsive-record-list';
import { CountDialog } from '@/components/inventory/count-dialog';
import { MinStockDialog } from '@/components/inventory/min-stock-dialog';
import { ActionButton } from '@/components/records/action-button';
import {
  WasteDialog,
  wasteErrorMessage,
} from '@/components/inventory/waste-dialog';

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
 * It answers the question of the day: how much of each ingredient is left.
 * What has been moving lives in its own screen, the movements. The value of the stock, the insumos that ran
 * out and what has to be bought live in the panel.
 */
export function AdminInventoryPage() {
  const user = useAuth((s) => s.user);
  const { canManageCatalog, canManageInventory } = usePermissions();
  const inventoryQuery = useInventory();
  const setMinStock = useSetMinStock();
  const createWaste = useCreateWaste();
  const createCount = useCreateCount();

  const [wasteOpen, setWasteOpen] = useState(false);
  const [wasteError, setWasteError] = useState<string | null>(null);
  const [countOpen, setCountOpen] = useState(false);
  const [countError, setCountError] = useState<string | null>(null);
  const [minStockItem, setMinStockItem] = useState<InventoryItem | null>(null);

  const view = inventoryQuery.data;
  const items = view?.items ?? [];

  // The error of a write belongs to the dialog that is open: it is cleared
  // whenever the dialog opens, so a stale message does not render above
  // empty fields.
  useEffect(() => {
    setWasteError(null);
  }, [wasteOpen]);

  useEffect(() => {
    setCountError(null);
  }, [countOpen]);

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
      header: 'Valor a última compra',
      // The value of one ingredient can be a fraction of a sol: the precise
      // formatter shows it instead of rounding it to S/ 0.00.
      render: (item) => formatPrecisePrice(item.unitValue),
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
        <div className="flex justify-end">
          <ActionButton
            label="Ajustar mínimo"
            icon={SlidersHorizontal}
            onClick={() => setMinStockItem(item)}
          />
        </div>
      ),
    });
  }

  return (
    <section className="space-y-6">
      <header className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
          <h1 className="font-heading text-2xl font-semibold">Inventario</h1>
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
                        <dt className="text-muted-foreground">
                          Valor a última compra
                        </dt>
                        <dd>{formatPrecisePrice(item.unitValue)}</dd>
                        <dt className="text-muted-foreground">Última compra</dt>
                        <dd>{formatDate(item.lastPurchasedAt)}</dd>
                      </dl>
                      {canManageInventory && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setMinStockItem(item)}
                        >
                          <SlidersHorizontal aria-hidden="true" />
                          Ajustar mínimo
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                </article>
              )}
            />
          )}
      </section>

      <MinStockDialog
        item={minStockItem}
        onOpenChange={(open) => {
          if (!open) setMinStockItem(null);
        }}
        isSaving={setMinStock.isPending}
        onSave={(item, minStock) =>
          setMinStock.mutate(
            { id: item.id, minStock },
            { onSuccess: () => setMinStockItem(null) },
          )
        }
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
