import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ShoppingCart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../store/auth';
import { usePermissions } from '../../hooks/use-permissions';
import {
  inventoryKeys,
  useInventory,
  useMovements,
} from '../../hooks/use-inventory';
import { useCreatePurchase } from '../../hooks/use-purchases';
import { toApiError } from '../../lib/api';
import {
  aggregateDailyFlow,
  aggregateStockValue,
  aggregateWaste,
  daysAgoIso,
} from '../../lib/dashboard';
import { formatPrice } from '../../lib/format';
import { formatQuantity, INGREDIENT_UNIT_LABELS } from '../../lib/ingredients';
import type { PurchaseSuggestionLine } from '../../lib/inventory';
import type { CreatePurchaseInput } from '../../lib/purchases';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ResponsiveRecordList } from '@/components/records/responsive-record-list';
import type { RecordColumn } from '@/components/records/responsive-record-list';
import { AmountBars } from '@/components/dashboard/amount-bars';
import { DailyFlowChart } from '@/components/dashboard/daily-flow-chart';
import {
  PurchaseFormDialog,
  type InitialPurchaseLine,
} from '@/components/purchases/purchase-form-dialog';

/** How many days back the charts of the panel reach. */
const WINDOW_DAYS = 30;

/**
 * The message of a refusal, as the person reads it.
 */
function writeErrorMessage(err: unknown, fallback: string): string {
  const apiErr = toApiError(err);
  if (apiErr.message && apiErr.message.trim()) return apiErr.message;
  return fallback;
}

/**
 * The screen of the panel of the business.
 *
 * It answers the three questions of the day in one look: how much money is
 * stored, how many insumo ran out and what has to be bought. The charts
 * tell the same story with pictures: what entered the store, what left it,
 * where the money is stored and what was thrown away.
 */
export function AdminPanelPage() {
  const user = useAuth((s) => s.user);
  const { canManageCatalog } = usePermissions();
  const inventoryQuery = useInventory();
  const movementsQuery = useMovements({
    // The same window the chart draws: today and the 29 days before it.
    from: daysAgoIso(WINDOW_DAYS - 1),
  });
  const createPurchase = useCreatePurchase();
  const queryClient = useQueryClient();

  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);

  // The error of a write belongs to the dialog that is open: it is cleared
  // whenever the dialog opens, so a stale message does not render above
  // empty fields.
  useEffect(() => {
    setPurchaseError(null);
  }, [purchaseOpen]);

  const view = inventoryQuery.data;
  const items = view?.items ?? [];
  const suggestion = view?.purchaseSuggestion ?? [];
  const movements = movementsQuery.data ?? [];

  // The items by id: the suggestion carries the stock in usage units and the
  // item carries the factor, so the screen can say it in purchase units too.
  const itemsById = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
  );

  // The three charts, calculated from what the API already sent.
  const flow = useMemo(
    () => aggregateDailyFlow(movements, WINDOW_DAYS),
    [movements],
  );
  const stockValue = useMemo(
    () => aggregateStockValue(items),
    [items],
  );
  const waste = useMemo(() => aggregateWaste(movements), [movements]);

  // What the missing stock costs, at the last price paid.
  const purchaseEstimate = useMemo(
    () =>
      suggestion.reduce(
        (total, line) => total + line.quantity * line.unitPrice,
        0,
      ),
    [suggestion],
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

  // The panel is the work of the team: the buyer stays out, and the screen
  // says so instead of showing empty numbers.
  if (user && !canManageCatalog) {
    return (
      <Card className="text-muted-foreground">
        <CardContent className="space-y-3">
          {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
          <h1 className="font-heading text-2xl font-semibold text-foreground">
            Panel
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
        // panel on screen is stale until it is read again.
        void queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
      },
      onError: (err) =>
        setPurchaseError(
          writeErrorMessage(err, 'No pudimos registrar la compra'),
        ),
    });
  };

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

  const loading = inventoryQuery.isLoading || movementsQuery.isLoading;

  return (
    <section className="space-y-6">
      <header className="space-y-1">
        {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
        <h1 className="font-heading text-2xl font-semibold">Panel</h1>
        <p className="text-sm text-muted-foreground">
          Lo que hay guardado, lo que falta y lo que entra y sale del almacén
        </p>
      </header>

      <span role="status" className="sr-only">
        {loading ? 'Cargando el panel' : ''}
      </span>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="space-y-1">
            <p className="text-sm text-muted-foreground">
              Valor de lo guardado
            </p>
            {loading ? (
              <Skeleton className="h-8 w-32" />
            ) : (
              <p className="font-heading text-2xl font-semibold">
                {view ? formatPrice(view.totalValue) : '—'}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              A lo que se está pagando hoy
            </p>
            {view && (
              <p className="text-xs text-muted-foreground">
                {`Costo real de lo que hay: ${formatPrice(view.totalFifoValue)}`}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-1">
            <p className="text-sm text-muted-foreground">
              Por debajo del mínimo
            </p>
            {loading ? (
              <Skeleton className="h-8 w-32" />
            ) : (
              <p className="font-heading text-2xl font-semibold">
                {view ? `${view.lowStockCount}` : '—'}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              De {items.length} insumos del negocio
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-1">
            <p className="text-sm text-muted-foreground">Para comprar</p>
            {loading ? (
              <Skeleton className="h-8 w-32" />
            ) : (
              <p className="font-heading text-2xl font-semibold">
                {`${suggestion.length}`}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              {suggestion.length > 0
                ? `Alrededor de ${formatPrice(purchaseEstimate)}`
                : 'Ningún insumo necesita reposición'}
            </p>
          </CardContent>
        </Card>
      </div>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              {/* A real h2: the heading of the chart. */}
              <h2 className="font-heading text-lg font-semibold">
                Entradas y salidas del almacén
              </h2>
              <p className="text-sm text-muted-foreground">
                En soles, de los últimos {WINDOW_DAYS} días
              </p>
            </div>
            {loading ? (
              <Skeleton className="h-48 w-full" />
            ) : (
              <DailyFlowChart points={flow} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <h2 className="font-heading text-lg font-semibold">
                Valor del stock por insumo
              </h2>
              <p className="text-sm text-muted-foreground">
                A lo que se está pagando hoy
              </p>
            </div>
            {loading ? (
              <Skeleton className="h-48 w-full" />
            ) : (
              <AmountBars
                items={stockValue}
                title="Valor del stock por insumo"
                emptyMessage="Todavía no hay stock guardado en el almacén."
              />
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <h2 className="font-heading text-lg font-semibold">
                Merma por insumo
              </h2>
              <p className="text-sm text-muted-foreground">
                El dinero que se perdió en los últimos {WINDOW_DAYS} días
              </p>
            </div>
            {loading ? (
              <Skeleton className="h-48 w-full" />
            ) : (
              <AmountBars
                items={waste}
                tone="destructive"
                title="Merma por insumo"
                emptyMessage="No se registró merma en los últimos 30 días."
              />
            )}
          </CardContent>
        </Card>
      </section>

      <section className="space-y-3">
        {/* A real h2: the heading of the list of what to buy. */}
        <h2 className="font-heading text-lg font-semibold">Qué hay que comprar</h2>

        {!loading && suggestion.length === 0 && (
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
                        <dt className="text-muted-foreground">
                          Precio por unidad
                        </dt>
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

      {view && view.lowStockCount > 0 && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <AlertTriangle aria-hidden="true" className="size-4" />
          {`${view.lowStockCount} insumo por debajo de su mínimo. Revisa la lista de arriba para comprar.`}
        </p>
      )}

      <PurchaseFormDialog
        open={purchaseOpen}
        onOpenChange={setPurchaseOpen}
        isSubmitting={createPurchase.isPending}
        serverError={purchaseError}
        initialLines={initialLines}
        onSubmit={handleCreatePurchase}
      />
    </section>
  );
}
