import { useId } from 'react';
import { Trash2 } from 'lucide-react';
import { formatPrice, formatPrecisePrice } from '@/lib/format';
import type { Ingredient } from '@/lib/ingredients';
import { INGREDIENT_UNIT_LABELS } from '@/lib/ingredients';
import type { RecipeIngredientInput } from '@/lib/recipes';
import { Button } from '@/components/ui/button';
import { NumberInput } from '@/components/ui/number-input';
import { Label } from '@/components/ui/label';
import { TableCell, TableRow } from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export function IngredientRow({
  line,
  ingredient,
  catalog,
  otherSelectedIds,
  missingIngredientName,
  onChange,
  onRemove,
  canRemove,
}: {
  line: RecipeIngredientInput;
  ingredient: Ingredient | undefined;
  catalog: Ingredient[];
  otherSelectedIds: Set<string>;
  missingIngredientName?: string;
  onChange: (next: RecipeIngredientInput) => void;
  onRemove: () => void;
  canRemove: boolean;
}) {
  // Radix Select has no empty-value item, so the label/control pairs need
  // explicit ids. The caller keys rows by index, so no id arrives as a prop.
  const rowId = useId();
  const ingredientSelectId = `${rowId}-ingredient`;
  const quantityInputId = `${rowId}-quantity`;
  const isMissing = line.ingredientId.length > 0 && ingredient === undefined;
  const quantityLabel = ingredient
    ? `Cantidad (${INGREDIENT_UNIT_LABELS[ingredient.usageUnit]})`
    : 'Cantidad';
  const quantity = Number.isFinite(line.quantityUsed) ? line.quantityUsed : 0;
  // Same operand the backend multiplies: cost per usage unit. Showing it next
  // to the quantity makes the line read as cantidad × precio = costo instead of
  // asking the vendor to trust a number that comes out of nowhere.
  const unitCost = ingredient
    ? ingredient.purchasePrice / ingredient.conversionFactor
    : 0;
  const partialCost = ingredient ? quantity * unitCost : 0;
  const usageUnitLabel = ingredient
    ? INGREDIENT_UNIT_LABELS[ingredient.usageUnit]
    : '';
  const purchaseUnitLabel = ingredient
    ? INGREDIENT_UNIT_LABELS[ingredient.purchaseUnit]
    : '';
  // When the insumo is bought and used in the same unit the conversion factor is
  // 1 and both prices are the same number; one line is enough in that case.
  const showsConversion =
    ingredient !== undefined && unitCost !== ingredient.purchasePrice;
  // Hide insumos already chosen by the OTHER rows, but never hide this row's
  // own selection, so a duplicate keeps its value visible instead of blanking.
  const options = catalog.filter(
    (candidate) =>
      !otherSelectedIds.has(candidate.id) || candidate.id === line.ingredientId,
  );
  const hasAlternatives = options.some(
    (candidate) => candidate.id !== line.ingredientId,
  );
  const hasNoOptions = options.length === 0;

  return (
    <TableRow className="align-top">
      <TableCell className="min-w-[200px] whitespace-normal">
        <Label htmlFor={ingredientSelectId} className="sr-only">
          Insumo
        </Label>
        <Select
          value={line.ingredientId}
          onValueChange={(value) => onChange({ ...line, ingredientId: value })}
          required
        >
          <SelectTrigger id={ingredientSelectId} className="w-full">
            <SelectValue
              placeholder={
                hasNoOptions
                  ? 'No quedan insumos disponibles'
                  : 'Selecciona un insumo'
              }
            />
          </SelectTrigger>
          <SelectContent>
            {isMissing && (
              <SelectItem value={line.ingredientId}>
                {missingIngredientName
                  ? `${missingIngredientName} (no disponible)`
                  : 'Insumo no disponible'}
              </SelectItem>
            )}
            {options.map((candidate) => (
              <SelectItem key={candidate.id} value={candidate.id}>
                {candidate.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {/* role=status rather than aria-live on the select itself: a live region
            has to pre-exist and announce its own content change. The node stays
            mounted and only toggles its visibility, so the row announces the
            notice when the last free insumo is taken. */}
        <p
          role="status"
          className={
            hasNoOptions ? 'mt-1 text-xs text-muted-foreground' : 'sr-only'
          }
        >
          {hasNoOptions
            ? 'Todos los insumos ya están en otras filas. Quita una fila o cambia otro insumo para liberar uno.'
            : ''}
        </p>
        {!hasNoOptions && !hasAlternatives && line.ingredientId.length > 0 && (
          <p className="mt-1 text-xs text-muted-foreground">
            No hay otros insumos libres para esta fila.
          </p>
        )}
      </TableCell>
      <TableCell className="w-[150px]">
        <Label htmlFor={quantityInputId} className="sr-only">
          {quantityLabel}
        </Label>
        <div className="flex items-center gap-2">
          <NumberInput
            id={quantityInputId}
            step="0.01"
            min="0"
            value={line.quantityUsed}
            onValueChange={(next) => onChange({ ...line, quantityUsed: next })}
            required
          />
          {ingredient && (
            <span className="text-xs text-muted-foreground">
              {usageUnitLabel}
            </span>
          )}
        </div>
      </TableCell>
      <TableCell className="pt-4">
        {ingredient ? (
          <>
            <p className="font-medium text-foreground">
              {formatPrice(ingredient.purchasePrice)}{' '}
              <span className="text-xs font-normal text-muted-foreground">
                por {purchaseUnitLabel}
              </span>
            </p>
            {showsConversion && (
              <p className="text-xs text-muted-foreground">
                {formatPrecisePrice(unitCost)} por {usageUnitLabel}
              </p>
            )}
          </>
        ) : (
          <p className="text-muted-foreground">—</p>
        )}
      </TableCell>
      <TableCell className="pt-4 text-right font-medium text-foreground">
        {formatPrice(partialCost)}
      </TableCell>
      <TableCell className="w-10 text-right">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onRemove}
          disabled={!canRemove}
          aria-label="Quitar insumo"
          title="Quitar insumo"
        >
          <Trash2 aria-hidden="true" className="text-destructive" />
        </Button>
      </TableCell>
    </TableRow>
  );
}
