import { useEffect, useState } from 'react';
import { Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../store/auth';
import { usePermissions } from '../../hooks/use-permissions';
import {
  useCreateSupplier,
  useDeleteSupplier,
  useSuppliers,
  useUpdateSupplier,
} from '../../hooks/use-purchases';
import { toApiError } from '../../lib/api';
import { formatDate, formatPrice } from '../../lib/format';
import type { SupplierView } from '../../lib/purchases';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ResponsiveRecordList } from '@/components/records/responsive-record-list';
import type { RecordColumn } from '@/components/records/responsive-record-list';
import { SupplierActions } from '@/components/suppliers/supplier-actions';
import { SupplierCard } from '@/components/suppliers/supplier-card';
import {
  SupplierFormDialog,
  type SupplierFormValues,
} from '@/components/suppliers/supplier-form-dialog';

const LOADING_LABEL = 'Cargando proveedores';

/**
 * The message of a refusal, as the person reads it.
 *
 * The message of the server comes first: it says why the supplier could not
 * be saved. The fallback is only for the answer that does not carry one.
 */
function writeErrorMessage(err: unknown, fallback: string): string {
  const apiErr = toApiError(err);
  if (apiErr.message && apiErr.message.trim()) return apiErr.message;
  return fallback;
}

/**
 * The catalogue of the suppliers of the business.
 *
 * A supplier is the counterparty of the business: who sells us, how much was
 * spent there and when was the last time. It has its own screen because it
 * is a catalogue, not a document: the purchases that mention it live in their
 * own screen.
 */
export function AdminSuppliersPage() {
  const user = useAuth((s) => s.user);
  const { canManageCatalog } = usePermissions();
  const suppliersQuery = useSuppliers();
  const createSupplier = useCreateSupplier();
  const updateSupplier = useUpdateSupplier();
  const deleteSupplier = useDeleteSupplier();

  const [createOpen, setCreateOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierView | null>(
    null,
  );
  const [supplierError, setSupplierError] = useState<string | null>(null);

  // The error of a write belongs to the dialog that is open: it is cleared
  // whenever the target changes, so a stale message does not render above
  // empty fields.
  useEffect(() => {
    setSupplierError(null);
  }, [createOpen, editingSupplier]);

  // The catalogue is written by the whole staff: the employee writes it as the
  // owner does. The buyer stays out, and the screen says so instead of
  // showing an empty list.
  if (user && !canManageCatalog) {
    return (
      <Card className="text-muted-foreground">
        <CardContent className="space-y-3">
          {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
          <h1 className="font-heading text-2xl font-semibold text-foreground">
            Proveedores
          </h1>
          <p className="text-sm">Esta sección es solo para el equipo del negocio.</p>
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

  const suppliers = suppliersQuery.data ?? [];

  const handleCreate = (values: SupplierFormValues) => {
    setSupplierError(null);
    createSupplier.mutate(
      {
        name: values.name,
        ...(values.phone ? { phone: values.phone } : {}),
        ...(values.notes ? { notes: values.notes } : {}),
      },
      {
        onSuccess: () => setCreateOpen(false),
        onError: (err) =>
          setSupplierError(
            writeErrorMessage(err, 'No pudimos crear el proveedor'),
          ),
      },
    );
  };

  const handleUpdate = (values: SupplierFormValues) => {
    if (!editingSupplier) return;
    setSupplierError(null);
    updateSupplier.mutate(
      {
        id: editingSupplier.id,
        input: {
          name: values.name,
          // An empty field takes the value away: the API stores a null.
          phone: values.phone || null,
          notes: values.notes || null,
        },
      },
      {
        onSuccess: () => setEditingSupplier(null),
        onError: (err) =>
          setSupplierError(
            writeErrorMessage(err, 'No pudimos actualizar el proveedor'),
          ),
      },
    );
  };

  const handleDelete = (supplier: SupplierView) => {
    deleteSupplier.mutate(supplier.id);
  };

  const columns: RecordColumn<SupplierView>[] = [
    {
      key: 'name',
      header: 'Nombre',
      className: 'text-foreground',
      render: (supplier) => supplier.name,
    },
    {
      key: 'phone',
      header: 'Teléfono',
      className: 'text-muted-foreground',
      render: (supplier) => supplier.phone ?? '—',
    },
    {
      key: 'purchasesCount',
      header: 'Compras',
      render: (supplier) => `${supplier.purchasesCount}`,
    },
    {
      key: 'totalSpent',
      header: 'Gasto total',
      render: (supplier) => formatPrice(supplier.totalSpent),
    },
    {
      key: 'lastPurchaseAt',
      header: 'Última compra',
      className: 'text-muted-foreground',
      render: (supplier) => formatDate(supplier.lastPurchaseAt),
    },
    {
      key: 'actions',
      header: 'Acciones',
      headerClassName: 'text-right',
      render: (supplier) => (
        <SupplierActions
          supplier={supplier}
          onEdit={() => {
            setSupplierError(null);
            setEditingSupplier(supplier);
          }}
          onDelete={() => handleDelete(supplier)}
          isDeleting={
            deleteSupplier.isPending && deleteSupplier.variables === supplier.id
          }
        />
      ),
    },
  ];

  return (
    <section className="space-y-6">
      <header className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
          <h1 className="font-heading text-2xl font-semibold">Proveedores</h1>
          <p className="text-sm text-muted-foreground">
            De quién compra el negocio, cuánto se le ha comprado y cuándo fue la
            última vez
          </p>
        </div>
        <Button
          type="button"
          onClick={() => {
            setSupplierError(null);
            setCreateOpen(true);
          }}
        >
          <Truck aria-hidden="true" />
          Agregar proveedor
        </Button>
      </header>

      <section className="space-y-3">
        {/* A real h2, not CardTitle: CardTitle renders a div, which would leave the section without a heading element. */}
        <h2 className="font-heading text-lg font-semibold">Proveedores existentes</h2>

        {/* role=status rather than aria-live on the skeleton: a live region has to
            pre-exist and announce its own content change, not the decorative bars. */}
        <span role="status" className="sr-only">
          {suppliersQuery.isLoading ? LOADING_LABEL : ''}
        </span>

        {suppliersQuery.isLoading && (
          <div aria-hidden="true">
            <Card>
              <CardContent className="space-y-3">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
              </CardContent>
            </Card>
          </div>
        )}

        {!suppliersQuery.isLoading && suppliersQuery.isError && (
          <Alert variant="destructive">
            <AlertTitle>No pudimos cargar los proveedores</AlertTitle>
            <AlertDescription>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  void suppliersQuery.refetch();
                }}
              >
                Reintentar
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {!suppliersQuery.isLoading &&
          !suppliersQuery.isError &&
          suppliers.length === 0 && (
            <Card className="text-muted-foreground">
              <CardContent className="space-y-1">
                <p>Todavía no hay proveedores registrados.</p>
                <p>Agrega un proveedor para identificar de quién compra el negocio.</p>
              </CardContent>
            </Card>
          )}

        {!suppliersQuery.isLoading &&
          !suppliersQuery.isError &&
          suppliers.length > 0 && (
            <ResponsiveRecordList
              records={suppliers}
              columns={columns}
              getRowKey={(supplier) => supplier.id}
              renderCard={(supplier) => (
                <SupplierCard
                  supplier={supplier}
                  onEdit={() => {
                    setSupplierError(null);
                    setEditingSupplier(supplier);
                  }}
                  onDelete={() => handleDelete(supplier)}
                  isDeleting={
                    deleteSupplier.isPending &&
                    deleteSupplier.variables === supplier.id
                  }
                />
              )}
            />
          )}
      </section>

      <SupplierFormDialog
        mode="create"
        open={createOpen}
        onOpenChange={(open) => {
          if (!open) setCreateOpen(false);
        }}
        isSubmitting={createSupplier.isPending}
        serverError={supplierError}
        onSubmit={handleCreate}
      />

      <SupplierFormDialog
        mode="edit"
        open={editingSupplier !== null}
        onOpenChange={(open) => {
          if (!open) setEditingSupplier(null);
        }}
        supplier={editingSupplier}
        isSubmitting={updateSupplier.isPending}
        serverError={supplierError}
        onSubmit={handleUpdate}
      />
    </section>
  );
}
