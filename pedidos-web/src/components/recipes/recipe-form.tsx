import { FormEvent, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useIngredients } from '../../hooks/use-ingredients';
import { formatPrice, formatPercent } from '@/lib/format';
import type { Ingredient } from '@/lib/ingredients';
import type { RecipeFormInput, RecipeIngredientInput } from '@/lib/recipes';
import { IngredientRow } from '@/components/recipes/ingredient-row';
import { validateRecipe } from '@/components/recipes/validate-recipe';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NumberInput } from '@/components/ui/number-input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface CostBreakdown {
  costoInsumos: number;
  igv: number;
  manoObra: number;
  costoProd: number;
  precioVenta: number;
}

// Mirrors calculate() in pedidos-api/src/modules/recipes/recipes.service.ts:
//   costoInsumos = Σ quantityUsed × (purchasePrice / conversionFactor)
//   igv          = costoInsumos * 0.18
//   manoObra     = costoInsumos * (manoObra / 100)
//   costoProd    = costoInsumos + igv + manoObra
//   precioVenta  = costoProd * (1 + utilidad / 100)
// The duplication is deliberate: the client only shows a live preview, while the
// backend remains the single source of truth for the persisted cost.
function calculateCost(
  lines: RecipeIngredientInput[],
  ingredientsById: Map<string, Ingredient>,
  utilidad: number,
  manoObra: number,
): CostBreakdown {
  const costoInsumos = lines.reduce((sum, line) => {
    const ingredient = ingredientsById.get(line.ingredientId);
    if (!ingredient) return sum;
    const unitCost = ingredient.purchasePrice / ingredient.conversionFactor;
    if (!Number.isFinite(line.quantityUsed)) return sum;
    return sum + line.quantityUsed * unitCost;
  }, 0);
  // A field being retyped is NaN until a number is typed; the preview treats it
  // as 0 and validateRecipe rejects it on submit.
  const rate = (value: number) => (Number.isFinite(value) ? value : 0);
  utilidad = rate(utilidad);
  manoObra = rate(manoObra);
  const igv = costoInsumos * 0.18;
  const costoManoObra = costoInsumos * (manoObra / 100);
  const costoProd = costoInsumos + igv + costoManoObra;
  const precioVenta = costoProd * (1 + utilidad / 100);
  return { costoInsumos, igv, manoObra: costoManoObra, costoProd, precioVenta };
}

interface RecipeFormProps {
  formId: string;
  idPrefix: string;
  initialName?: string;
  initialIngredients?: RecipeIngredientInput[];
  initialIngredientNames?: Record<string, string | undefined>;
  initialUtilidad?: number;
  initialManoObra?: number;
  /** The useful life of what the recipe makes, in days. */
  initialShelfLifeDays?: number | null;
  serverError: string | null;
  onSubmit: (input: RecipeFormInput) => void;
}

/**
 * Recipe form body shared by the create and edit dialogs. It owns its fields,
 * its validation and its `<form>` element, but not the submit button: the
 * dialog renders that in its footer and associates it through `form={formId}`.
 * `idPrefix` stays a deterministic literal so the field ids
 * (`#recipe-create-name`, `#recipe-edit-utilidad`) remain stable across mounts,
 * while `formId` is the dialog-generated value that links the form to that
 * footer submit button.
 */
export function RecipeForm({
  formId,
  idPrefix,
  initialName,
  initialIngredients,
  initialIngredientNames,
  initialUtilidad,
  initialManoObra,
  initialShelfLifeDays,
  serverError,
  onSubmit,
}: RecipeFormProps) {
  // The recipe references the shared insumo catalog, so the form cannot offer a
  // usable row (nor a valid submission) until the catalog is loaded.
  const ingredientsQuery = useIngredients({ refetchOnMount: 'always' });
  const catalog = ingredientsQuery.data ?? [];
  const ingredientsById = useMemo(
    () => new Map(catalog.map((ingredient) => [ingredient.id, ingredient])),
    [catalog],
  );

  const nameInputId = `${idPrefix}-name`;
  const utilidadInputId = `${idPrefix}-utilidad`;
  const manoObraInputId = `${idPrefix}-mano-obra`;
  const shelfLifeInputId = `${idPrefix}-vida-util`;

  // Visible and announced loading text are the same string; one constant keeps
  // them from drifting apart.
  const loadingLabel = 'Cargando insumos…';

  const [name, setName] = useState(initialName ?? '');
  const [utilidad, setUtilidad] = useState(initialUtilidad ?? 100);
  const [manoObra, setManoObra] = useState(initialManoObra ?? 20);
  // The useful life is optional and it is kept as text while it is being
  // written: an empty field means "this recipe does not say how long it
  // keeps", which is not the same as zero days.
  const [shelfLifeDays, setShelfLifeDays] = useState(
    initialShelfLifeDays != null ? String(initialShelfLifeDays) : '',
  );
  const [ingredients, setIngredients] = useState<RecipeIngredientInput[]>(
    initialIngredients && initialIngredients.length > 0
      ? initialIngredients
      : [{ ingredientId: '', quantityUsed: 0 }],
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const breakdown = useMemo(
    () => calculateCost(ingredients, ingredientsById, utilidad, manoObra),
    [ingredients, ingredientsById, utilidad, manoObra],
  );

  const updateIngredient = (index: number, next: RecipeIngredientInput) => {
    setIngredients((prev) => prev.map((row, i) => (i === index ? next : row)));
  };

  const addIngredient = () => {
    setIngredients((prev) => [
      ...prev,
      { ingredientId: '', quantityUsed: 0 },
    ]);
  };

  const removeIngredient = (index: number) => {
    setIngredients((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError(null);
    const trimmedName = name.trim();
    const v = validateRecipe(
      trimmedName,
      ingredients,
      ingredientsById,
      utilidad,
      manoObra,
    );
    if (v) {
      setValidationError(v);
      return;
    }

    const trimmedShelfLife = shelfLifeDays.trim();
    const days = trimmedShelfLife === '' ? undefined : Number(trimmedShelfLife);
    if (days !== undefined && (!Number.isInteger(days) || days < 1 || days > 3650)) {
      setValidationError('La vida útil debe ser un número entero entre 1 y 3650 días');
      return;
    }

    // The useful life travels with the payload: the screen that owns the
    // mutation sends it.
    onSubmit({ name: trimmedName, ingredients, utilidad, manoObra, shelfLifeDays: days });
  };

  const formBody = (
    <form id={formId} onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1">
        <Label htmlFor={nameInputId}>Nombre</Label>
        <Input
          id={nameInputId}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          minLength={1}
          maxLength={200}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor={utilidadInputId}>Utilidad (%)</Label>
          <NumberInput
            id={utilidadInputId}
            step="0.01"
            min="0"
            value={utilidad}
            onValueChange={setUtilidad}
            required
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={manoObraInputId}>Mano de obra (%)</Label>
          <NumberInput
            id={manoObraInputId}
            step="0.01"
            min="0"
            value={manoObra}
            onValueChange={setManoObra}
            required
          />
        </div>
      </div>

      {/* The useful life is optional: it is the default expiration of the
          production batches made with this recipe. Without it, every batch
          has to bring its own expiration date. */}
      <div className="space-y-1">
        <Label htmlFor={shelfLifeInputId}>Vida útil (días)</Label>
        <Input
          id={shelfLifeInputId}
          type="number"
          step="1"
          min="1"
          max="3650"
          inputMode="numeric"
          placeholder="3"
          value={shelfLifeDays}
          onChange={(e) => setShelfLifeDays(e.target.value)}
        />
        <p className="text-xs text-muted-foreground">
          Opcional. Es el vencimiento por defecto de los lotes de este producto.
        </p>
      </div>

      <div className="space-y-2">
        <span className="text-sm font-medium text-foreground">Insumos</span>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Insumo</TableHead>
              <TableHead>Cantidad</TableHead>
              <TableHead>Precio</TableHead>
              <TableHead className="text-right">Costo</TableHead>
              <TableHead className="w-10">
                <span className="sr-only">Acciones</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
          {ingredients.map((row, index) => {
            const otherSelectedIds = new Set(
              ingredients
                .filter((_, otherIndex) => otherIndex !== index)
                .map((other) => other.ingredientId)
                .filter((id) => id.length > 0),
            );
            return (
              <IngredientRow
                key={index}
                line={row}
                ingredient={ingredientsById.get(row.ingredientId)}
                catalog={catalog}
                otherSelectedIds={otherSelectedIds}
                missingIngredientName={initialIngredientNames?.[row.ingredientId]}
                onChange={(next) => updateIngredient(index, next)}
                onRemove={() => removeIngredient(index)}
                canRemove={ingredients.length > 1}
              />
            );
          })}
          </TableBody>
        </Table>
        <Button type="button" variant="outline" onClick={addIngredient}>
          <Plus aria-hidden="true" />
          Agregar insumo
        </Button>
      </div>

      <div className="rounded-lg border border-border bg-muted/50 p-3 space-y-1 text-sm">
        <p>
          Costo insumos: <span className="font-medium">{formatPrice(breakdown.costoInsumos)}</span>
        </p>
        <p>
          IGV (18%): <span className="font-medium">{formatPrice(breakdown.igv)}</span>
        </p>
        <p>
          Mano de obra ({formatPercent(manoObra)}): <span className="font-medium">{formatPrice(breakdown.manoObra)}</span>
        </p>
        <p>
          Costo producción: <span className="font-medium">{formatPrice(breakdown.costoProd)}</span>
        </p>
        <p>
          Precio sugerido ({formatPercent(utilidad)}):{' '}
          <span className="font-semibold text-primary">
            {formatPrice(breakdown.precioVenta)}
          </span>
        </p>
        <p>
          Ganancia por unidad:{' '}
          <span className="font-semibold">
            {formatPrice(breakdown.precioVenta - breakdown.costoProd)}
          </span>
        </p>
      </div>

      {validationError && (
        <p className="text-sm text-destructive" role="alert">
          {validationError}
        </p>
      )}

      {serverError && (
        <p className="text-sm text-destructive" role="alert">
          {serverError}
        </p>
      )}
    </form>
  );

  if (ingredientsQuery.isLoading) {
    // aria-busy on the same node tells assistive tech to hold announcements,
    // which would suppress the very region we want; the loading text is visible
    // here, so the root itself is the region.
    return (
      <div role="status" className="space-y-2">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
        <p className="text-sm text-muted-foreground">{loadingLabel}</p>
      </div>
    );
  }

  if (ingredientsQuery.isError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>
          No pudimos cargar los insumos. Sin el catálogo no es posible armar
          la receta.
        </AlertTitle>
        <AlertDescription>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              void ingredientsQuery.refetch();
            }}
          >
            Reintentar
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (catalog.length === 0) {
    return (
      <Card className="text-muted-foreground">
        <CardContent className="space-y-2">
          <p>Para crear una receta primero necesitas insumos en el catálogo.</p>
          <Link
            to="/admin/ingredients"
            className="inline-block text-sm font-medium text-primary hover:underline"
          >
            Crear insumos →
          </Link>
        </CardContent>
      </Card>
    );
  }

  return formBody;
}
