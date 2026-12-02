import { useEffect, useId, useState, type FormEvent } from 'react';
import { PackagePlus, Trash2, Trash2 as WasteIcon, X } from 'lucide-react';
import {
  useBatches,
  useCreateBatch,
  useDeleteBatch,
  useWriteOffBatch,
} from '../../hooks/use-production';
import { usePermissions } from '../../hooks/use-permissions';
import { toApiError } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { BATCH_STATE_LABEL, type Batch, type BatchState } from '../../lib/production';
import {
  BatchWasteDialog,
  batchWasteErrorMessage,
} from '@/components/inventory/batch-waste-dialog';
import type { PanelProduct } from '../../lib/products';
import { ActionButton } from '@/components/records/action-button';
import { ResponsiveRecordList } from '@/components/records/responsive-record-list';
import type { RecordColumn } from '@/components/records/responsive-record-list';
import { FormDialog } from '@/components/records/form-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { DateField } from '@/components/ui/date-field';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';

interface ProductionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The product whose production is being managed, or null when there is none. */
  product: PanelProduct | null;
}

/** The tone of each state of a batch. */
const BATCH_STATE_BADGE: Record<BatchState, 'default' | 'secondary' | 'destructive'> = {
  DISPONIBLE: 'default',
  AGOTADO: 'secondary',
  VENCIDO: 'destructive',
};

/**
 * The production of a product: the lots that were made and the form that
 * registers a new one.
 *
 * The availability is never computed here: the backend says how many units are
 * left, how many are reserved and how many were delivered, and the dialog
 * shows it.
 */
export function ProductionDialog({ open, onOpenChange, product }: ProductionDialogProps) {
  const formId = useId();
  const productId = product?.id;

  const batchesQuery = useBatches(open ? productId : undefined);
  const createBatch = useCreateBatch();
  const deleteBatch = useDeleteBatch();
  const writeOffBatch = useWriteOffBatch();
  const { canManageInventory } = usePermissions();

  const [wasteBatchId, setWasteBatchId] = useState<string | null>(null);
  const [wasteError, setWasteError] = useState<string | null>(null);

  const [quantity, setQuantity] = useState('');
  const [producedAt, setProducedAt] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  // Every open starts from an empty form: the lots of the previous product
  // must not leak into this one.
  useEffect(() => {
    if (!open) return;
    setQuantity('');
    setProducedAt('');
    setExpiresAt('');
    setValidationError(null);
  }, [open, productId]);

  const batches = batchesQuery.data ?? [];

  const createError = createBatch.error
    ? toApiError(createBatch.error).message || 'No pudimos registrar la producción'
    : null;
  const deleteError = deleteBatch.error
    ? toApiError(deleteBatch.error).message || 'No pudimos eliminar el lote'
    : null;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError(null);
    if (!productId) return;

    const units = Number(quantity);
    if (!Number.isInteger(units) || units < 1) {
      setValidationError('La cantidad debe ser un número entero mayor que 0');
      return;
    }

    createBatch.mutate(
      {
        productId,
        quantity: units,
        producedAt: producedAt ? toIsoStartOfDay(producedAt) : undefined,
        expiresAt: expiresAt ? toIsoEndOfDay(expiresAt) : undefined,
      },
      {
        onSuccess: () => {
          setQuantity('');
          setProducedAt('');
          setExpiresAt('');
        },
      },
    );
  };

  const columns: RecordColumn<Batch>[] = [
    {
      key: 'quantity',
      header: 'Unidades',
      render: (batch) => batch.quantity,
    },
    {
      key: 'producedAt',
      header: 'Elaborado',
      className: 'text-muted-foreground',
      render: (batch) => formatDate(batch.producedAt),
    },
    {
      key: 'expiresAt',
      header: 'Vence',
      className: 'text-muted-foreground',
      render: (batch) => formatDate(batch.expiresAt),
    },
    {
      key: 'reserved',
      header: 'Reservado',
      className: 'text-muted-foreground',
      render: (batch) => batch.reserved,
    },
    {
      key: 'delivered',
      header: 'Entregado',
      className: 'text-muted-foreground',
      render: (batch) => batch.delivered,
    },
    {
      key: 'available',
      header: 'Disponible',
      render: (batch) => batch.available,
    },
    {
      key: 'state',
      header: 'Estado',
      render: (batch) => (
        <Badge variant={BATCH_STATE_BADGE[batch.state]}>
          {BATCH_STATE_LABEL[batch.state]}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Acciones',
      headerClassName: 'text-right',
      render: (batch) => (
        <div className="flex justify-end gap-2">
          {canManageInventory && (
            <ActionButton
              label="Dar de baja unidades"
              icon={WasteIcon}
              onClick={() => setWasteBatchId(batch.id)}
              disabled={batch.available <= 0}
            />
          )}
          <BatchDeleteButton
            batch={batch}
            isDeleting={
              deleteBatch.isPending && deleteBatch.variables === batch.id
            }
            onDelete={() => deleteBatch.mutate(batch.id)}
          />
        </div>
      ),
    },
  ];

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={product ? `Producción de ${product.name}` : 'Producción'}
      description="Cada lote es una producción: lo que se elaboró, lo que está reservado y lo que queda disponible."
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={createBatch.isPending}
          >
            <X aria-hidden="true" />
            Cerrar
          </Button>
          <Button type="submit" form={formId} disabled={createBatch.isPending}>
            <PackagePlus aria-hidden="true" />
            {createBatch.isPending ? 'Registrando…' : 'Registrar producción'}
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <section className="space-y-3">
          {/* A real h2: the dialog title is the heading of the product, this one
              is the heading of the lots. */}
          <h2 className="font-heading text-lg font-semibold">Lotes</h2>

          {/* role=status rather than aria-live on the skeleton: a live region has
              to pre-exist and announce its own content change. */}
          <span role="status" className="sr-only">
            {batchesQuery.isLoading ? 'Cargando lotes' : ''}
          </span>

          {batchesQuery.isLoading && (
            <div aria-hidden="true" className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          )}

          {!batchesQuery.isLoading && batchesQuery.isError && (
            <Alert variant="destructive">
              <AlertTitle>No pudimos cargar los lotes</AlertTitle>
              <AlertDescription>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    void batchesQuery.refetch();
                  }}
                >
                  Reintentar
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {!batchesQuery.isLoading && !batchesQuery.isError && batches.length === 0 && (
            <Card className="text-muted-foreground">
              <CardContent>
                <p>Todavía no hay lotes registrados para este producto.</p>
              </CardContent>
            </Card>
          )}

          {!batchesQuery.isLoading && !batchesQuery.isError && batches.length > 0 && (
            <ResponsiveRecordList
              records={batches}
              columns={columns}
              getRowKey={(batch) => batch.id}
              renderCard={(batch) => <BatchCard batch={batch} />}
            />
          )}

          {deleteError && (
            <p className="text-sm text-destructive" role="alert">
              {deleteError}
            </p>
          )}
        </section>

        <section className="space-y-3">
          {/* A real h2: the heading of the form that registers a new lot. */}
          <h2 className="font-heading text-lg font-semibold">Registrar producción</h2>

          <form id={formId} onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="production-quantity">Unidades</Label>
                <Input
                  id="production-quantity"
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  placeholder="12"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="production-produced-at">Elaborado (opcional)</Label>
                <DateField
                  id="production-produced-at"
                  value={producedAt}
                  onValueChange={setProducedAt}
                  clearable
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="production-expires-at">Vence (opcional)</Label>
                <DateField
                  id="production-expires-at"
                  value={expiresAt}
                  onValueChange={setExpiresAt}
                  clearable
                />
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              Si no escribes la fecha de vencimiento, se usa la vida útil de la
              receta del producto.
            </p>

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

      <BatchWasteDialog
        open={wasteBatchId !== null}
        onOpenChange={(open) => {
          if (!open) setWasteBatchId(null);
        }}
        batch={batches.find((row) => row.id === wasteBatchId) ?? null}
        isSubmitting={writeOffBatch.isPending}
        serverError={wasteError}
        onSubmit={(input) => {
          setWasteError(null);
          if (!wasteBatchId) return;
          writeOffBatch.mutate(
            { id: wasteBatchId, input },
            {
              onSuccess: () => setWasteBatchId(null),
              onError: (err) => setWasteError(batchWasteErrorMessage(err)),
            },
          );
        }}
      />
    </FormDialog>
  );
}

/**
 * The delete of a lot.
 *
 * The confirmation asks before the delete, and the refusal of the backend (a
 * lot with reserved units) is shown in the dialog, where the person who
 * registered it can see it.
 */
function BatchDeleteButton({
  batch,
  isDeleting,
  onDelete,
}: {
  batch: Batch;
  isDeleting: boolean;
  onDelete: () => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="destructive"
          size="icon-xs"
          disabled={isDeleting}
          aria-label="Eliminar lote"
          title="Eliminar lote"
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {`¿Eliminar el lote de ${batch.quantity} unidades?`}
          </AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>
            <X aria-hidden="true" />
            Cancelar
          </AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onDelete}>
            <Trash2 aria-hidden="true" />
            Eliminar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** The mobile card of a lot. */
function BatchCard({ batch }: { batch: Batch }) {
  return (
    <article>
      <Card>
        <CardContent className="space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="font-medium">{batch.quantity} unidades</p>
              <p className="text-sm text-muted-foreground">
                Elaborado {formatDate(batch.producedAt)} · Vence{' '}
                {formatDate(batch.expiresAt)}
              </p>
            </div>
            <Badge variant={BATCH_STATE_BADGE[batch.state]}>
              {BATCH_STATE_LABEL[batch.state]}
            </Badge>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Reservado</dt>
            <dd>{batch.reserved}</dd>
            <dt className="text-muted-foreground">Entregado</dt>
            <dd>{batch.delivered}</dd>
            <dt className="text-muted-foreground">Disponible</dt>
            <dd>{batch.available}</dd>
          </dl>
        </CardContent>
      </Card>
    </article>
  );
}

/**
 * A day of the calendar as an ISO instant.
 *
 * The date is taken at the local midnight, so the day that the person wrote is
 * the day that everybody reads back, whatever the timezone of the browser is.
 */
function toIsoStartOfDay(day: string): string {
  return new Date(`${day}T00:00:00`).toISOString();
}

/**
 * The last instant of a day of the calendar.
 *
 * A lot that "expires on the 22nd" is good **on** the 22nd: it is sold
 * during that day and it is gone from the 23rd on. The expiration is
 * therefore the end of the day that was written, not its beginning.
 */
function toIsoEndOfDay(day: string): string {
  return new Date(`${day}T23:59:59.999`).toISOString();
}
