import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../store/auth';
import { usePermissions } from '../../hooks/use-permissions';
import {
  useCreateRecipe,
  useDeleteRecipe,
  useRecipes,
  useUpdateRecipe,
} from '../../hooks/use-recipes';
import { toApiError } from '../../lib/api';
import { formatPrice, formatPercent } from '../../lib/format';
import type { Recipe, RecipeFormInput } from '../../lib/recipes';
import { RecipeFormDialog } from '@/components/recipes/recipe-form-dialog';
import { RecipeCard } from '@/components/recipes/recipe-card';
import { RecipeActions } from '@/components/recipes/recipe-actions';
import { ResponsiveRecordList } from '@/components/records/responsive-record-list';
import type { RecordColumn } from '@/components/records/responsive-record-list';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

const CREATE_RECIPE_DESCRIPTION =
  'Elige insumos del catálogo y su cantidad. Calculamos el costo y el precio sugerido al guardar.';

// 400 invalid payload: the backend already names the offending insumos
// ("ingredientes no encontrados: ...") or the duplicate line ("insumo repetido
// en la receta"), so its Spanish message is shown verbatim.
function badRequestMessage(err: unknown): string {
  const apiErr = toApiError(err);
  return apiErr.message || 'Los datos de la receta no son válidos';
}

export function AdminRecipesPage() {
  const user = useAuth((s) => s.user);
  const { canManageCatalog } = usePermissions();
  const recipesQuery = useRecipes();
  const create = useCreateRecipe();
  const update = useUpdateRecipe();
  const remove = useDeleteRecipe();

  const [createServerError, setCreateServerError] = useState<string | null>(
    null,
  );
  const [createOpen, setCreateOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editServerError, setEditServerError] = useState<string | null>(null);

  // The dialog receives the write errors as props and does not own them, so the
  // page clears them whenever the edit target changes.
  useEffect(() => {
    setEditServerError(null);
  }, [editingId]);

  // The catalog of the business is read and written by the whole staff: the
  // employee writes it as the owner does. The buyer stays out, and the screen
  // says so instead of showing an empty list.
  if (user && !canManageCatalog) {
    return (
      <Card className="text-muted-foreground">
        <CardContent className="space-y-3">
          {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
          <h1 className="font-heading text-2xl font-semibold text-foreground">Recetas</h1>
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

  const sortedRecipes = recipesQuery.data ?? [];

  const handleCreate = (input: RecipeFormInput) => {
    setCreateServerError(null);
    create.mutate(
      {
        name: input.name,
        ingredients: input.ingredients,
        utilidad: input.utilidad,
        manoObra: input.manoObra,
        // The useful life travels with the write: the batches made with
        // this recipe expire that many days later.
        shelfLifeDays: input.shelfLifeDays ?? null,
      },
      {
        onSuccess: () => {
          setCreateOpen(false);
        },
        onError: (err) => {
          const apiErr = toApiError(err);
          if (apiErr.status === 400) {
            setCreateServerError(badRequestMessage(err));
          } else if (apiErr.status === 403) {
            setCreateServerError('Solo el equipo del negocio puede crear recetas');
          } else if (apiErr.status === 409) {
            setCreateServerError(apiErr.message || 'Conflicto al crear la receta');
          } else {
            setCreateServerError(apiErr.message || 'No pudimos crear la receta');
          }
        },
      },
    );
  };

  const handleUpdate = (input: RecipeFormInput) => {
    if (!editingId) return;
    setEditServerError(null);
    update.mutate(
      {
        id: editingId,
        input: {
          name: input.name,
          ingredients: input.ingredients,
          utilidad: input.utilidad,
          manoObra: input.manoObra,
          // An emptied field is a `null`: the recipe stops having a useful
          // life and its batches have to bring their own expiration.
          shelfLifeDays: input.shelfLifeDays ?? null,
        },
      },
      {
        onSuccess: () => {
          setEditingId(null);
        },
        onError: (err) => {
          const apiErr = toApiError(err);
          if (apiErr.status === 400) {
            setEditServerError(badRequestMessage(err));
          } else if (apiErr.status === 403) {
            setEditServerError('Solo el equipo del negocio puede editar las recetas');
          } else if (apiErr.status === 404) {
            setEditServerError('La receta ya no existe');
          } else {
            setEditServerError(
              apiErr.message || 'No pudimos guardar los cambios',
            );
          }
        },
      },
    );
  };

  const handleDelete = (recipe: Recipe) => {
    remove.mutate(recipe.id);
  };

  const columns: RecordColumn<Recipe>[] = [
    { key: 'name', header: 'Nombre', className: 'text-foreground', render: (recipe) => recipe.name },
    {
      key: 'ingredients',
      header: 'Insumos',
      className: 'text-muted-foreground',
      render: (recipe) => `${recipe.ingredients.length} insumo${recipe.ingredients.length === 1 ? '' : 's'}`,
    },
    { key: 'utilidad', header: 'Utilidad', className: 'text-muted-foreground', render: (recipe) => formatPercent(recipe.utilidad) },
    { key: 'manoObra', header: 'Mano de obra', className: 'text-muted-foreground', render: (recipe) => formatPercent(recipe.manoObra) },
    {
      key: 'cost',
      header: 'Costo producción',
      className: 'text-right text-muted-foreground',
      headerClassName: 'text-right',
      render: (recipe) => formatPrice(recipe.totalCost),
    },
    {
      key: 'price',
      header: 'Precio sugerido',
      className: 'text-right text-primary font-medium',
      headerClassName: 'text-right',
      render: (recipe) => formatPrice(recipe.suggestedPrice),
    },
    {
      key: 'profit',
      header: 'Ganancia',
      className: 'text-right text-foreground font-medium',
      headerClassName: 'text-right',
      render: (recipe) => formatPrice(recipe.suggestedPrice - recipe.totalCost),
    },
    {
      key: 'actions',
      header: 'Acciones',
      headerClassName: 'text-right',
      render: (recipe) => (
        <RecipeActions
          recipe={recipe}
          onEdit={() => setEditingId(recipe.id)}
          onDelete={() => handleDelete(recipe)}
          isDeleting={remove.isPending && remove.variables === recipe.id}
        />
      ),
    },
  ];

  return (
    <section className="space-y-6">
      <header className="flex items-center justify-between gap-3">
        <div className="space-y-1">
          {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
          <h1 className="font-heading text-2xl font-semibold">Recetas</h1>
          {user?.name && (
            <p className="text-sm text-muted-foreground">
              Recetas del negocio con sus costos
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/admin/products"
            className="text-sm font-medium text-primary hover:underline"
          >
            Agregar al catálogo →
          </Link>
          {canManageCatalog && (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus aria-hidden="true" />
              Crear receta
            </Button>
          )}
        </div>
      </header>

      <section className="space-y-3">
        {/* A real h2, not CardTitle: CardTitle renders a div, which would leave the section without a heading element. */}
        <h2 className="font-heading text-lg font-semibold">Recetas existentes</h2>

        {/* The always-mounted status region sits inside this wrapper: the span is
            sr-only (absolutely positioned), so it adds no flow height wherever it
            sits, and this wrapper carries no spacing utility, so no sibling gains
            a margin-block-end in either state. */}
        <div>
          {/* role=status rather than aria-live on the skeleton: a live region has
              to pre-exist and announce its own content change, not the decorative bars. */}
          <span role="status" className="sr-only">
            {recipesQuery.isLoading ? 'Cargando recetas' : ''}
          </span>

          {recipesQuery.isLoading && (
            <div aria-hidden="true" className="space-y-3">
              <Card>
                <CardContent className="space-y-3">
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-4 w-1/2" />
                </CardContent>
              </Card>
            </div>
          )}

          {!recipesQuery.isLoading && recipesQuery.isError && (
            <Alert variant="destructive">
              <AlertTitle>No pudimos cargar las recetas</AlertTitle>
              <AlertDescription>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    void recipesQuery.refetch();
                  }}
                >
                  Reintentar
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {!recipesQuery.isLoading && !recipesQuery.isError && sortedRecipes.length === 0 && (
            <Card className="text-muted-foreground">
              <CardContent>
                <p>Aún no hay recetas creadas.</p>
              </CardContent>
            </Card>
          )}

          {!recipesQuery.isLoading && !recipesQuery.isError && sortedRecipes.length > 0 && (
            <ResponsiveRecordList
              records={sortedRecipes}
              columns={columns}
              getRowKey={(recipe) => recipe.id}
              renderCard={(recipe) => (
                <RecipeCard
                  recipe={recipe}
                  onEdit={() => setEditingId(recipe.id)}
                  onDelete={() => handleDelete(recipe)}
                  isDeleting={remove.isPending && remove.variables === recipe.id}
                />
              )}
            />
          )}
        </div>
      </section>

      <RecipeFormDialog
        mode="create"
        open={createOpen}
        onOpenChange={setCreateOpen}
        description={CREATE_RECIPE_DESCRIPTION}
        size="xl"
        isSubmitting={create.isPending}
        serverError={createServerError}
        onSubmit={handleCreate}
      />
      <RecipeFormDialog
        mode="edit"
        open={editingId !== null}
        onOpenChange={(open) => {
          if (!open) setEditingId(null);
        }}
        recipeId={editingId ?? undefined}
        size="xl"
        isSubmitting={update.isPending}
        serverError={editServerError}
        onSubmit={handleUpdate}
      />
    </section>
  );
}
