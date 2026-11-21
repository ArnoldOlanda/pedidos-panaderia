import { useState } from 'react';
import { Package, Pencil, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../store/auth';
import { usePermissions } from '../../hooks/use-permissions';
import { usePanelProducts } from '../../hooks/use-panel-products';
import { usePublishProduct } from '../../hooks/use-publish-product';
import {
  useUpdateProductListing,
  type ProductListingValues,
} from '../../hooks/use-update-product-listing';
import { toApiError } from '../../lib/api';
import { formatDate, formatPercent, formatPrice, formatUnits } from '../../lib/format';
import { PRODUCT_STATUS_BADGE, PRODUCT_STATUS_LABEL, productStatus } from '../../lib/product-status';
import type { PanelProduct } from '../../lib/products';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ProductFormDialog } from '@/components/products/product-form-dialog';
import type { CatalogProductInput } from '@/components/products/product-form';
import { ProductCard } from '@/components/products/product-card';
import { ProductionDialog } from '@/components/products/production-dialog';
import { ProductListingDialog } from '@/components/products/product-listing-dialog';
import { ProductStockActions } from '@/components/products/product-stock-actions';
import { ProductVisibilityActions } from '@/components/products/product-visibility-actions';
import { ResponsiveRecordList } from '@/components/records/responsive-record-list';
import type { RecordColumn } from '@/components/records/responsive-record-list';
import { Skeleton } from '@/components/ui/skeleton';

const LOADING_LABEL = 'Cargando productos';

/** What the three states of the catalog mean, in one line. */
const VISIBILITY_EXPLANATION =
  'Visible: sale en la tienda. Oculto: no aparece. Agotado: aparece pero no se puede pedir.';

function ProductSkeleton() {
  return (
    <Card>
      <CardContent className="space-y-3">
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
      </CardContent>
    </Card>
  );
}

export function AdminProductsPage() {
  const user = useAuth((s) => s.user);
  const canPublish = usePermissions().canPublishProducts;

  const productsQuery = usePanelProducts();
  const publish = usePublishProduct();
  const updateListing = useUpdateProductListing();

  const [createOpen, setCreateOpen] = useState<boolean>(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [listingError, setListingError] = useState<string | null>(null);
  const [productionId, setProductionId] = useState<string | null>(null);

  const publishErrorStatus = publish.error ? toApiError(publish.error).status : null;

  const products = productsQuery.data ?? [];
  const editingProduct: PanelProduct | null =
    products.find((product) => product.id === editingId) ?? null;
  const productionProduct: PanelProduct | null =
    products.find((product) => product.id === productionId) ?? null;

  const columns: RecordColumn<PanelProduct>[] = [
    { key: 'name', header: 'Nombre', className: 'text-foreground', render: (product) => product.name },
    {
      key: 'recipeName',
      header: 'Receta',
      className: 'text-muted-foreground',
      render: (product) => product.recipeName || '—',
    },
    {
      key: 'cost',
      header: 'Costo',
      className: 'text-muted-foreground',
      render: (product) => formatPrice(product.cost),
    },
    {
      key: 'price',
      header: 'Precio',
      className: 'text-right text-primary font-medium',
      headerClassName: 'text-right',
      render: (product) => formatPrice(product.price),
    },
    {
      key: 'profit',
      header: 'Ganancia',
      className: 'text-right text-foreground font-medium',
      headerClassName: 'text-right',
      render: (product) => formatPrice(product.profit),
    },
    {
      key: 'margin',
      header: 'Margen',
      className: 'text-right text-muted-foreground',
      headerClassName: 'text-right',
      render: (product) => formatPercent(product.margin),
    },
    {
      key: 'stock',
      header: 'Stock',
      render: (product) =>
        product.stockTracked
          ? formatUnits(product.available ?? 0)
          : 'Sin control de stock',
    },
    {
      key: 'expiry',
      header: 'Caduca',
      className: 'text-muted-foreground',
      render: (product) => formatDate(product.nextExpiry),
    },
    {
      key: 'status',
      header: 'Estado',
      render: (product) => {
        const status = productStatus(product.visibility);
        return <Badge {...PRODUCT_STATUS_BADGE[status]}>{PRODUCT_STATUS_LABEL[status]}</Badge>;
      },
    },
    {
      key: 'actions',
      header: 'Acciones',
      headerClassName: 'text-right',
      render: (product) => (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setProductionId(product.id)}
          >
            <Package aria-hidden="true" />
            Producción
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setListingError(null);
              setEditingId(product.id);
            }}
          >
            <Pencil aria-hidden="true" />
            Editar ficha
          </Button>
          <ProductStockActions product={product} />
          <ProductVisibilityActions product={product} />
        </div>
      ),
    },
  ];

  const handlePublish = (input: CatalogProductInput) => {
    setServerError(null);
    publish.mutate(input, {
      onSuccess: () => {
        setCreateOpen(false);
      },
      onError: (err) => {
        setServerError(
          toApiError(err).message || 'No pudimos agregar el producto al catálogo',
        );
      },
    });
  };

  const handleListingSubmit = (input: ProductListingValues) => {
    if (!editingId) return;
    setListingError(null);
    updateListing.mutate(
      { id: editingId, ...input },
      {
        onSuccess: () => {
          setEditingId(null);
        },
        onError: (err) => {
          setListingError(
            toApiError(err).message || 'No pudimos guardar la ficha del producto',
          );
        },
      },
    );
  };

  if (user && !canPublish) {
    return (
      <Card className="text-muted-foreground">
        <CardContent className="space-y-3">
          {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
          <h1 className="font-heading text-2xl font-semibold text-foreground">Catálogo del negocio</h1>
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

  return (
    <section className="space-y-6">
      <header className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
          <h1 className="font-heading text-2xl font-semibold">Catálogo del negocio</h1>
          {user?.name && (
            <p className="text-sm text-muted-foreground">
              Administras el catálogo como {user.name}
            </p>
          )}
        </div>
        <Button type="button" onClick={() => setCreateOpen(true)}>
          <Plus aria-hidden="true" />
          Agregar al catálogo
        </Button>
      </header>

      <section className="space-y-3">
        {/* A real h2, not CardTitle: CardTitle renders a div, which would leave the section without a heading element. */}
        <h2 className="font-heading text-lg font-semibold">Productos del catálogo</h2>

        {/* The catalog is permanent: what changes is whether a product is
            offered, out of the menu or exhausted. */}
        <p className="text-sm text-muted-foreground">{VISIBILITY_EXPLANATION}</p>

        {/* role=status rather than aria-live on the skeleton: a live region has to
            pre-exist and announce its own content change, not the decorative bars. */}
        <span role="status" className="sr-only">
          {productsQuery.isLoading ? LOADING_LABEL : ''}
        </span>

        {productsQuery.isLoading && (
          <div aria-hidden="true" className="space-y-3">
            <ProductSkeleton />
            <ProductSkeleton />
          </div>
        )}

        {!productsQuery.isLoading && productsQuery.isError && (
          <Alert variant="destructive">
            <AlertTitle>No pudimos cargar los productos</AlertTitle>
            <AlertDescription>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  void productsQuery.refetch();
                }}
              >
                Reintentar
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {!productsQuery.isLoading && !productsQuery.isError && products.length === 0 && (
          <Card className="text-muted-foreground">
            <CardContent className="space-y-1">
              <p>Todavía no hay productos en el catálogo.</p>
              <p className="text-sm">Usa «Agregar al catálogo» para poner el primero.</p>
            </CardContent>
          </Card>
        )}

        {!productsQuery.isLoading && !productsQuery.isError && products.length > 0 && (
          <ResponsiveRecordList
            records={products}
            columns={columns}
            getRowKey={(product) => product.id}
            renderCard={(product) => (
              <ProductCard
                product={product}
                onEdit={() => {
                  setListingError(null);
                  setEditingId(product.id);
                }}
                onProduction={() => setProductionId(product.id)}
              />
            )}
          />
        )}
      </section>

      <ProductFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        size="lg"
        isSubmitting={publish.isPending}
        serverError={serverError}
        publishErrorStatus={publishErrorStatus}
        onSubmit={handlePublish}
      />

      <ProductListingDialog
        open={editingId !== null}
        onOpenChange={(open) => {
          if (!open) setEditingId(null);
        }}
        product={editingProduct}
        isSubmitting={updateListing.isPending}
        serverError={listingError}
        onSubmit={handleListingSubmit}
      />

      <ProductionDialog
        open={productionId !== null}
        onOpenChange={(open) => {
          if (!open) setProductionId(null);
        }}
        product={productionProduct}
      />
    </section>
  );
}
