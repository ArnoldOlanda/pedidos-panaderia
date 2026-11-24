import { Link } from 'react-router-dom';
import { useAuth } from '../../store/auth';
import { usePermissions } from '../../hooks/use-permissions';
import { useCostReport } from '../../hooks/use-production';
import { formatPrice } from '../../lib/format';
import type { CostReportRow } from '../../lib/production';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ResponsiveRecordList } from '@/components/records/responsive-record-list';
import type { RecordColumn } from '@/components/records/responsive-record-list';

/**
 * What the production really cost.
 *
 * The recipes cost the ingredients at today's price, and that is what the
 * catalog is priced with. This screen answers the other question: what did
 * the production cost, what did it sell for and what was lost. The cost is
 * the fifo one: what was really paid.
 */
export function AdminCostsPage() {
  const user = useAuth((s) => s.user);
  const { canManageCatalog } = usePermissions();
  const costsQuery = useCostReport();
  const rows = costsQuery.data ?? [];

  // The report is the work of the team: the buyer stays out, and the screen
  // says so instead of showing an empty list.
  if (user && !canManageCatalog) {
    return (
      <Card className="text-muted-foreground">
        <CardContent className="space-y-3">
          {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
          <h1 className="font-heading text-2xl font-semibold text-foreground">
            Costo real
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

  const columns: RecordColumn<CostReportRow>[] = [
    {
      key: 'productName',
      header: 'Producto',
      className: 'text-foreground',
      render: (row) => row.productName,
    },
    {
      key: 'batches',
      header: 'Lotes',
      render: (row) => `${row.batches}`,
    },
    {
      key: 'producedUnits',
      header: 'Producidas',
      render: (row) => `${row.producedUnits}`,
    },
    {
      key: 'soldUnits',
      header: 'Vendidas',
      render: (row) => `${row.soldUnits}`,
    },
    {
      key: 'wastedUnits',
      header: 'Desperdiciadas',
      className: 'text-muted-foreground',
      render: (row) => `${row.wastedUnits}`,
    },
    {
      key: 'availableUnits',
      header: 'Disponibles',
      className: 'text-muted-foreground',
      render: (row) => `${row.availableUnits}`,
    },
    {
      key: 'realCostPerUnit',
      header: 'Costo real por unidad',
      render: (row) => formatPrice(row.realCostPerUnit),
    },
    {
      key: 'costOfSoldUnits',
      header: 'Costo de lo vendido',
      className: 'text-muted-foreground',
      render: (row) => formatPrice(row.costOfSoldUnits),
    },
    {
      key: 'revenue',
      header: 'Vendido',
      render: (row) => formatPrice(row.revenue),
    },
    {
      key: 'wasteCost',
      header: 'Costo de lo desperdiciado',
      className: 'text-muted-foreground',
      render: (row) => formatPrice(row.wasteCost),
    },
    {
      key: 'realMargin',
      header: 'Margen real',
      render: (row) => formatPrice(row.realMargin),
    },
  ];

  return (
    <section className="space-y-6">
      <header className="space-y-1">
        {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
        <h1 className="font-heading text-2xl font-semibold">Costo real</h1>
        <p className="text-sm text-muted-foreground">
          Lo que la producción costó de verdad (a FIFO), lo que se vendió y lo
          que se perdió
        </p>
      </header>

      <section className="space-y-3">
        {/* A real h2: the heading of the report. */}
        <h2 className="font-heading text-lg font-semibold">Por producto</h2>

        <span role="status" className="sr-only">
          {costsQuery.isLoading ? 'Cargando el costo real' : ''}
        </span>

        {costsQuery.isLoading && (
          <div aria-hidden="true">
            <Card>
              <CardContent className="space-y-3">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
              </CardContent>
            </Card>
          </div>
        )}

        {!costsQuery.isLoading && costsQuery.isError && (
          <Alert variant="destructive">
            <AlertTitle>No pudimos cargar el costo real</AlertTitle>
            <AlertDescription>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  void costsQuery.refetch();
                }}
              >
                Reintentar
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {!costsQuery.isLoading &&
          !costsQuery.isError &&
          rows.length === 0 && (
            <Card className="text-muted-foreground">
              <CardContent className="space-y-1">
                <p>Todavía no hay producción registrada.</p>
                <p>
                  Cuando el negocio registre un lote, aquí se verá lo que
                  costó de verdad.
                </p>
              </CardContent>
            </Card>
          )}

        {!costsQuery.isLoading &&
          !costsQuery.isError &&
          rows.length > 0 && (
            <ResponsiveRecordList
              records={rows}
              columns={columns}
              getRowKey={(row) => row.productId}
              renderCard={(row) => (
                <article>
                  <Card>
                    <CardContent className="space-y-2">
                      <p className="font-medium text-foreground">
                        {row.productName}
                      </p>
                      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                        <dt className="text-muted-foreground">Producidas</dt>
                        <dd>{`${row.producedUnits}`}</dd>
                        <dt className="text-muted-foreground">Vendidas</dt>
                        <dd>{`${row.soldUnits}`}</dd>
                        <dt className="text-muted-foreground">
                          Desperdiciadas
                        </dt>
                        <dd>{`${row.wastedUnits}`}</dd>
                        <dt className="text-muted-foreground">
                          Costo real por unidad
                        </dt>
                        <dd>{formatPrice(row.realCostPerUnit)}</dd>
                        <dt className="text-muted-foreground">Vendido</dt>
                        <dd>{formatPrice(row.revenue)}</dd>
                        <dt className="text-muted-foreground">Margen real</dt>
                        <dd>{formatPrice(row.realMargin)}</dd>
                      </dl>
                    </CardContent>
                  </Card>
                </article>
              )}
            />
          )}
      </section>
    </section>
  );
}
