import { useState } from 'react';
import { useMovements } from '@/hooks/use-inventory';
import { formatDate, formatPrecisePrice, formatPrice } from '@/lib/format';
import { formatQuantity } from '@/lib/ingredients';
import {
  MOVEMENT_TYPE_LABEL,
  type InventoryItem,
  type Movement,
  type MovementType,
} from '@/lib/inventory';
import { ResponsiveRecordList } from '@/components/records/responsive-record-list';
import type { RecordColumn } from '@/components/records/responsive-record-list';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';

interface MovementsListProps {
  /** The ingredients of the business, to filter by one of them. */
  items: InventoryItem[];
}

/** Radix does not accept an empty string as the value of an item. */
const ALL = '__all__';

/**
 * The color of a quantity: green when the movement brings stock in, red
 * when it takes it out.
 *
 * The sign of the quantity says the direction, so the color only has to
 * repeat it for the eye.
 */
function quantityClass(quantity: number): string {
  if (quantity > 0) return 'font-medium text-success-foreground';
  if (quantity < 0) return 'font-medium text-destructive';
  return 'text-muted-foreground';
}

/**
 * The ledger of the movements of the stock.
 *
 * It is the history of everything that entered or left the store: the
 * purchases, the production, the waste and the adjustments of the counts.
 */
export function MovementsList({ items }: MovementsListProps) {
  const [type, setType] = useState<string>(ALL);
  const [ingredientId, setIngredientId] = useState<string>(ALL);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const filters = {
    ...(type !== ALL ? { type: type as MovementType } : {}),
    ...(ingredientId !== ALL ? { ingredientId } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  };
  const movementsQuery = useMovements(filters);
  const movements = movementsQuery.data ?? [];

  const columns: RecordColumn<Movement>[] = [
    {
      key: 'occurredAt',
      header: 'Fecha',
      className: 'text-muted-foreground',
      render: (movement) => formatDate(movement.occurredAt),
    },
    {
      key: 'description',
      header: 'Movimiento',
      render: (movement) => movement.description,
    },
    {
      key: 'ingredient',
      header: 'Insumo',
      render: (movement) => movement.ingredientName,
    },
    {
      key: 'quantity',
      header: 'Cantidad',
      render: (movement) => (
        <span className={quantityClass(movement.quantity)}>
          {`${movement.quantity > 0 ? '+' : ''}${formatQuantity(movement.quantity)}`}
        </span>
      ),
    },
    {
      key: 'unitCost',
      header: 'Costo por unidad',
      className: 'text-muted-foreground',
      // The cost of one gram is often far below one sol: the precise
      // formatter shows it instead of rounding it to S/ 0.00.
      render: (movement) => formatPrecisePrice(movement.unitCost),
    },
    {
      key: 'totalCost',
      header: 'Total',
      render: (movement) => formatPrice(movement.totalCost),
    },
  ];

  return (
    <section className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="space-y-1">
          <Label htmlFor="movements-type">Tipo</Label>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger id="movements-type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos</SelectItem>
              {(Object.keys(MOVEMENT_TYPE_LABEL) as MovementType[]).map(
                (option) => (
                  <SelectItem key={option} value={option}>
                    {MOVEMENT_TYPE_LABEL[option]}
                  </SelectItem>
                ),
              )}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label htmlFor="movements-ingredient">Insumo</Label>
          <Select value={ingredientId} onValueChange={setIngredientId}>
            <SelectTrigger id="movements-ingredient">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos</SelectItem>
              {items.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label htmlFor="movements-from">Desde</Label>
          <Input
            id="movements-from"
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </div>

        <div className="space-y-1">
          <Label htmlFor="movements-to">Hasta</Label>
          <Input
            id="movements-to"
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
        </div>
      </div>

      <span role="status" className="sr-only">
        {movementsQuery.isLoading ? 'Cargando movimientos' : ''}
      </span>

      {movementsQuery.isLoading && (
        <div aria-hidden="true">
          <Card>
            <CardContent className="space-y-3">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
            </CardContent>
          </Card>
        </div>
      )}

      {!movementsQuery.isLoading && movementsQuery.isError && (
        <Alert variant="destructive">
          <AlertTitle>No pudimos cargar los movimientos</AlertTitle>
          <AlertDescription>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void movementsQuery.refetch();
              }}
            >
              Reintentar
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {!movementsQuery.isLoading &&
        !movementsQuery.isError &&
        movements.length === 0 && (
          <Card className="text-muted-foreground">
            <CardContent className="space-y-1">
              <p>No hay movimientos con esos filtros.</p>
              <p>
                Las compras, la producción, la merma y los conteos aparecen
                aquí.
              </p>
            </CardContent>
          </Card>
        )}

      {!movementsQuery.isLoading &&
        !movementsQuery.isError &&
        movements.length > 0 && (
          <ResponsiveRecordList
            records={movements}
            columns={columns}
            getRowKey={(movement) => movement.id}
            renderCard={(movement) => (
              <article>
                <Card>
                  <CardContent className="space-y-2">
                    <div className="space-y-1">
                      <p className="font-medium text-foreground">
                        {movement.description}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {`${movement.ingredientName} · ${formatDate(movement.occurredAt)}`}
                      </p>
                    </div>
                    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                      <dt className="text-muted-foreground">Cantidad</dt>
                      <dd className={quantityClass(movement.quantity)}>
                        {`${movement.quantity > 0 ? '+' : ''}${formatQuantity(movement.quantity)}`}
                      </dd>
                      <dt className="text-muted-foreground">Total</dt>
                      <dd>{formatPrice(movement.totalCost)}</dd>
                    </dl>
                  </CardContent>
                </Card>
              </article>
            )}
          />
        )}
    </section>
  );
}
