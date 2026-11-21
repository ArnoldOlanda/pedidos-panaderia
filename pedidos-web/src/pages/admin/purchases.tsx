import { useEffect, useState } from 'react';
import { Eye, ShoppingCart, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../store/auth';
import { usePermissions } from '../../hooks/use-permissions';
import {
  useCreatePurchase,
  useCreateSupplier,
  useDeleteSupplier,
  usePurchases,
  useSuppliers,
  useUpdateSupplier,
} from '../../hooks/use-purchases';
import { toApiError } from '../../lib/api';
import { formatDate, formatPrice } from '../../lib/format';
import type {
  CreatePurchaseInput,
  PurchaseOrderView,
  SupplierView,
} from '../../lib/purchases';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ActionButton } from '@/components/records/action-button';
import { ResponsiveRecordList } from '@/components/records/responsive-record-list';
import type { RecordColumn } from '@/components/records/responsive-record-list';
import { PurchaseDetailDialog } from '@/components/purchases/purchase-detail-dialog';
import { PurchaseFormDialog } from '@/components/purchases/purchase-form-dialog';
import { SupplierActions } from '@/components/purchases/supplier-actions';
import {
  SupplierFormDialog,
  type SupplierFormValues,
} from '@/components/purchases/supplier-form-dialog';

/**
 * The message of a refusal, as the person reads it.
 *
 * The message of the server comes first: it says why the purchase or the
 * supplier could not be saved. The fallback is only for the answer that does
 * not carry one.
 */
function writeErrorMessage(err: unknown, fallback: string): string {
  const apiErr = toApiError(err);
  if (apiErr.message && apiErr.message.trim()) return apiErr.message;
  return fallback;
}

/**
 * The screen of the purchases of the business.
 *
 * A purchase is a document: a date, an optional supplier, N lines of
 * ingredients and a total. The suppliers are administered here too, because
 * the purchase of the panel and its catalogue belong to the same section.
 */
export function AdminPurchasesPage() {
  const user = useAuth((s) => s.user);
  const { canManageCatalog } = usePermissions();
  const purchasesQuery = usePurchases();
  const suppliersQuery = useSuppliers();
  const createPurchase = useCreatePurchase();
  const createSupplier = useCreateSupplier();
  const updateSupplier = useUpdateSupplier();
  const deleteSupplier = useDeleteSupplier();

  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [detailPurchase, setDetailPurchase] =
    useState<PurchaseOrderView | null>(null);
  const [supplierOpen, setSupplierOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierView | null>(
    null,
  );
  const [supplierError, setSupplierError] = useState<string | null>(null);

  // The error of a write belongs to the dialog that is open: it is cleared
  // whenever the target changes, so a stale message does not render above
  // empty fields.
  useEffect(() => {
    setSupplierError(null);
  }, [supplierOpen, editingSupplier]);

  useEffect(() => {
    setPurchaseError(null);
  }, [purchaseOpen]);

  // The purchases are the work of the team: the buyer stays out, and the
  // screen says so instead of showing an empty list.
  if (user && !canManageCatalog) {
    return (
      <Card className="text-muted-foreground">
        <CardContent className="space-y-3">
          {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
          <h1 className="font-heading text-2xl font-semibold text-foreground">
            Compras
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

  const purchases = purchasesQuery.data ?? [];
  const suppliers = suppliersQuery.data ?? [];

  const handleCreatePurchase = (input: CreatePurchaseInput) => {
    setPurchaseError(null);
    createPurchase.mutate(input, {
      onSuccess: () => setPurchaseOpen(false),
      onError: (err) =>
        setPurchaseError(
          writeErrorMessage(err, 'No pudimos registrar la compra'),
        ),
    });
  };

  const handleCreateSupplier = (values: SupplierFormValues) => {
    setSupplierError(null);
    createSupplier.mutate(
      {
        name: values.name,
        ...(values.phone ? { phone: values.phone } : {}),
        ...(values.notes ? { notes: values.notes } : {}),
      },
      {
        onSuccess: () => setSupplierOpen(false),
        onError: (err) =>
          setSupplierError(
            writeErrorMessage(err, 'No pudimos crear el proveedor'),
          ),
      },
    );
  };

  const handleUpdateSupplier = (values: SupplierFormValues) => {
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

  const handleDeleteSupplier = (supplier: SupplierView) => {
    deleteSupplier.mutate(supplier.id);
  };

  const purchaseColumns: RecordColumn<PurchaseOrderView>[] = [
    {
      key: 'purchasedAt',
      header: 'Fecha',
      className: 'text-muted-foreground',
      render: (purchase) => formatDate(purchase.purchasedAt),
    },
    {
      key: 'supplier',
      header: 'Proveedor',
      render: (purchase) => purchase.supplierName ?? 'Sin proveedor',
    },
    {
      key: 'lines',
      header: 'Líneas',
      render: (purchase) => `${purchase.lines.length}`,
    },
    {
      key: 'total',
      header: 'Total',
      render: (purchase) => formatPrice(purchase.total),
    },
    {
      key: 'createdBy',
      header: 'Registró',
      className: 'text-muted-foreground',
      render: (purchase) => purchase.createdByName,
    },
    {
      key: 'actions',
      header: 'Acciones',
      headerClassName: 'text-right',
      render: (purchase) => (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <ActionButton
            label="Ver líneas"
            icon={Eye}
            onClick={() => setDetailPurchase(purchase)}
          />
        </div>
      ),
    },
  ];

  const supplierColumns: RecordColumn<SupplierView>[] = [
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
          onDelete={() => handleDeleteSupplier(supplier)}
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
          <h1 className="font-heading text-2xl font-semibold">Compras</h1>
          <p className="text-sm text-muted-foreground">
            Las compras del negocio: la fecha, el proveedor, los insumos y lo
            que costó todo
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setSupplierError(null);
              setSupplierOpen(true);
            }}
          >
            <Truck aria-hidden="true" />
            Agregar proveedor
          </Button>
          <Button
            type="button"
            onClick={() => {
              setPurchaseError(null);
              setPurchaseOpen(true);
            }}
          >
            <ShoppingCart aria-hidden="true" />
            Registrar compra
          </Button>
        </div>
      </header>

      <section className="space-y-3">
        {/* A real h2, not CardTitle: CardTitle renders a div, which would leave the section without a heading element. */}
        <h2 className="font-heading text-lg font-semibold">Compras registradas</h2>

        {/* role=status rather than aria-live on the skeleton: a live region has to
            pre-exist and announce its own content change, not the decorative bars. */}
        <span role="status" className="sr-only">
          {purchasesQuery.isLoading ? 'Cargando compras' : ''}
        </span>

        {purchasesQuery.isLoading && (
          <div aria-hidden="true">
            <Card>
              <CardContent className="space-y-3">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
              </CardContent>
            </Card>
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
              <CardContent className="space-y-1">
                <p>Todavía no hay compras registradas.</p>
                <p>Registra la primera compra para tener el historial del negocio.</p>
              </CardContent>
            </Card>
          )}

        {!purchasesQuery.isLoading &&
          !purchasesQuery.isError &&
          purchases.length > 0 && (
            <ResponsiveRecordList
              records={purchases}
              columns={purchaseColumns}
              getRowKey={(purchase) => purchase.id}
              renderCard={(purchase) => (
                <article>
                  <Card>
                    <CardContent className="space-y-2">
                      <div className="space-y-1">
                        <p className="font-medium text-foreground">
                          {formatDate(purchase.purchasedAt)}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {purchase.supplierName ?? 'Sin proveedor'}
                        </p>
                      </div>
                      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                        <dt className="text-muted-foreground">Líneas</dt>
                        <dd>{`${purchase.lines.length}`}</dd>
                        <dt className="text-muted-foreground">Total</dt>
                        <dd>{formatPrice(purchase.total)}</dd>
                        <dt className="text-muted-foreground">Registró</dt>
                        <dd>{purchase.createdByName}</dd>
                      </dl>
                      <div className="flex justify-end">
                        <ActionButton
                          label="Ver líneas"
                          icon={Eye}
                          onClick={() => setDetailPurchase(purchase)}
                        />
                      </div>
                    </CardContent>
                  </Card>
                </article>
              )}
            />
          )}
      </section>

      <section className="space-y-3">
        {/* A real h2, not CardTitle: the heading of the catalogue of the
            suppliers, under the section of the purchases. */}
        <h2 className="font-heading text-lg font-semibold">Proveedores</h2>

        <span role="status" className="sr-only">
          {suppliersQuery.isLoading ? 'Cargando proveedores' : ''}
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
              columns={supplierColumns}
              getRowKey={(supplier) => supplier.id}
              renderCard={(supplier) => (
                <article>
                  <Card>
                    <CardContent className="space-y-3">
                      <div className="space-y-1">
                        <p className="font-medium text-foreground">
                          {supplier.name}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {supplier.phone ?? 'Sin teléfono'}
                        </p>
                      </div>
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
                        onEdit={() => {
                          setSupplierError(null);
                          setEditingSupplier(supplier);
                        }}
                        onDelete={() => handleDeleteSupplier(supplier)}
                        isDeleting={
                          deleteSupplier.isPending &&
                          deleteSupplier.variables === supplier.id
                        }
                      />
                    </CardContent>
                  </Card>
                </article>
              )}
            />
          )}
      </section>

      <PurchaseFormDialog
        open={purchaseOpen}
        onOpenChange={setPurchaseOpen}
        isSubmitting={createPurchase.isPending}
        serverError={purchaseError}
        onSubmit={handleCreatePurchase}
      />

      <PurchaseDetailDialog
        open={detailPurchase !== null}
        onOpenChange={(open) => {
          if (!open) setDetailPurchase(null);
        }}
        purchase={detailPurchase}
      />

      <SupplierFormDialog
        mode="create"
        open={supplierOpen}
        onOpenChange={(open) => {
          if (!open) setSupplierOpen(false);
        }}
        isSubmitting={createSupplier.isPending}
        serverError={supplierError}
        onSubmit={handleCreateSupplier}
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
        onSubmit={handleUpdateSupplier}
      />
    </section>
  );
}
