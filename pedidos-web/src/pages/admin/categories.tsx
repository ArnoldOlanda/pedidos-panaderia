import { useEffect, useState } from 'react';
import { Tags } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../store/auth';
import { usePermissions } from '../../hooks/use-permissions';
import {
  useCategories,
  useCreateCategory,
  useDeleteCategory,
  useUpdateCategory,
} from '../../hooks/use-categories';
import { usePanelProducts } from '../../hooks/use-products';
import { toApiError } from '../../lib/api';
import type { CategoryView } from '../../lib/categories';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ResponsiveRecordList } from '@/components/records/responsive-record-list';
import type { RecordColumn } from '@/components/records/responsive-record-list';
import { CategoryActions } from '@/components/categories/category-actions';
import { CategoryCard } from '@/components/categories/category-card';
import {
  CategoryFormDialog,
  type CategoryFormValues,
} from '@/components/categories/category-form-dialog';

const LOADING_LABEL = 'Cargando categorías';

/**
 * The message of a refusal, as the person reads it.
 *
 * The message of the server comes first: it says why the category could not
 * be saved. The fallback is only for the answer that does not carry one.
 */
function writeErrorMessage(err: unknown, fallback: string): string {
  const apiErr = toApiError(err);
  if (apiErr.message && apiErr.message.trim()) return apiErr.message;
  return fallback;
}

/**
 * The catalog of the categories of the products.
 *
 * A category is a group of products: it is what the public catalog filters
 * by and what it groups the sections by. It has its own screen because it is
 * a catalog, not a field of the product: the products that belong to a
 * category live in the screen of the catalog.
 */
export function AdminCategoriesPage() {
  const user = useAuth((s) => s.user);
  const { canManageCatalog } = usePermissions();
  const categoriesQuery = useCategories();
  const productsQuery = usePanelProducts();
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const deleteCategory = useDeleteCategory();

  const [createOpen, setCreateOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryView | null>(
    null,
  );
  const [serverError, setServerError] = useState<string | null>(null);

  // The error of a write belongs to the dialog that is open: it is cleared
  // whenever the target changes, so a stale message does not render above
  // empty fields.
  useEffect(() => {
    setServerError(null);
  }, [createOpen, editingCategory]);

  // The catalogue is written by the whole staff: the employee writes it as
  // the owner does. The buyer stays out, and the screen says so instead of
  // showing an empty list.
  if (user && !canManageCatalog) {
    return (
      <Card className="text-muted-foreground">
        <CardContent className="space-y-3">
          {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
          <h1 className="font-heading text-2xl font-semibold text-foreground">
            Categorías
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

  const categories = categoriesQuery.data ?? [];
  const products = productsQuery.data ?? [];

  // How many products of the panel are in each category. The counter of the
  // server counts what the buyer can see; this one counts the whole panel,
  // the hidden products included: the person who writes the catalog wants to
  // know every product that is affected.
  const productCounts = new Map<string, number>();
  for (const product of products) {
    if (!product.category) continue;
    productCounts.set(
      product.category.id,
      (productCounts.get(product.category.id) ?? 0) + 1,
    );
  }
  const countOf = (category: CategoryView) => productCounts.get(category.id) ?? 0;

  const handleCreate = (values: CategoryFormValues) => {
    setServerError(null);
    createCategory.mutate(values, {
      onSuccess: () => setCreateOpen(false),
      onError: (err) =>
        setServerError(writeErrorMessage(err, 'No pudimos crear la categoría')),
    });
  };

  const handleUpdate = (values: CategoryFormValues) => {
    if (!editingCategory) return;
    setServerError(null);
    updateCategory.mutate(
      { id: editingCategory.id, input: values },
      {
        onSuccess: () => setEditingCategory(null),
        onError: (err) =>
          setServerError(
            writeErrorMessage(err, 'No pudimos actualizar la categoría'),
          ),
      },
    );
  };

  const handleDelete = (category: CategoryView) => {
    deleteCategory.mutate(category.id);
  };

  const columns: RecordColumn<CategoryView>[] = [
    {
      key: 'name',
      header: 'Nombre',
      className: 'text-foreground',
      render: (category) => category.name,
    },
    {
      key: 'products',
      header: 'Productos',
      render: (category) => `${countOf(category)}`,
    },
    {
      key: 'position',
      header: 'Orden',
      render: (category) => `${category.position}`,
    },
    {
      key: 'actions',
      header: 'Acciones',
      headerClassName: 'text-right',
      render: (category) => (
        <CategoryActions
          category={category}
          productCount={countOf(category)}
          onEdit={() => {
            setServerError(null);
            setEditingCategory(category);
          }}
          onDelete={() => handleDelete(category)}
          isDeleting={
            deleteCategory.isPending &&
            deleteCategory.variables === category.id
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
          <h1 className="font-heading text-2xl font-semibold">Categorías</h1>
          <p className="text-sm text-muted-foreground">
            Los grupos del catálogo: el comprador filtra y navega el catálogo
            por ellos
          </p>
        </div>
        <Button
          type="button"
          onClick={() => {
            setServerError(null);
            setCreateOpen(true);
          }}
        >
          <Tags aria-hidden="true" />
          Agregar categoría
        </Button>
      </header>

      <section className="space-y-3">
        {/* A real h2, not CardTitle: CardTitle renders a div, which would leave the section without a heading element. */}
        <h2 className="font-heading text-lg font-semibold">
          Categorías existentes
        </h2>

        <p className="text-sm text-muted-foreground">
          Un producto puede estar en una categoría o en ninguna. Al borrar una
          categoría, sus productos no se borran: quedan sin categoría.
        </p>

        {/* role=status rather than aria-live on the skeleton: a live region has to
            pre-exist and announce its own content change, not the decorative bars. */}
        <span role="status" className="sr-only">
          {categoriesQuery.isLoading ? LOADING_LABEL : ''}
        </span>

        {categoriesQuery.isLoading && (
          <div aria-hidden="true">
            <Card>
              <CardContent className="space-y-3">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
              </CardContent>
            </Card>
          </div>
        )}

        {!categoriesQuery.isLoading && categoriesQuery.isError && (
          <Alert variant="destructive">
            <AlertTitle>No pudimos cargar las categorías</AlertTitle>
            <AlertDescription>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  void categoriesQuery.refetch();
                }}
              >
                Reintentar
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {!categoriesQuery.isLoading &&
          !categoriesQuery.isError &&
          categories.length === 0 && (
            <Card className="text-muted-foreground">
              <CardContent className="space-y-1">
                <p>Todavía no hay categorías.</p>
                <p className="text-sm">
                  Agrega una para agrupar los productos del catálogo.
                </p>
              </CardContent>
            </Card>
          )}

        {!categoriesQuery.isLoading &&
          !categoriesQuery.isError &&
          categories.length > 0 && (
            <ResponsiveRecordList
              records={categories}
              columns={columns}
              getRowKey={(category) => category.id}
              renderCard={(category) => (
                <CategoryCard
                  category={category}
                  productCount={countOf(category)}
                  onEdit={() => {
                    setServerError(null);
                    setEditingCategory(category);
                  }}
                  onDelete={() => handleDelete(category)}
                  isDeleting={
                    deleteCategory.isPending &&
                    deleteCategory.variables === category.id
                  }
                />
              )}
            />
          )}
      </section>

      <CategoryFormDialog
        mode="create"
        open={createOpen}
        onOpenChange={(open) => {
          if (!open) setCreateOpen(false);
        }}
        isSubmitting={createCategory.isPending}
        serverError={serverError}
        onSubmit={handleCreate}
      />

      <CategoryFormDialog
        mode="edit"
        open={editingCategory !== null}
        onOpenChange={(open) => {
          if (!open) setEditingCategory(null);
        }}
        category={editingCategory}
        isSubmitting={updateCategory.isPending}
        serverError={serverError}
        onSubmit={handleUpdate}
      />
    </section>
  );
}
