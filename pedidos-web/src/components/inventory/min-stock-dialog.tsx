import { useId, useState, type FormEvent } from 'react';
import { Save, Sparkles, X } from 'lucide-react';
import { formatQuantity, INGREDIENT_UNIT_LABELS } from '@/lib/ingredients';
import type { InventoryItem } from '@/lib/inventory';
import { FormDialog } from '@/components/records/form-dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NumberInput } from '@/components/ui/number-input';

interface MinStockDialogProps {
  /** The ingredient whose minimum is adjusted; the dialog is open while set. */
  item: InventoryItem | null;
  onOpenChange: (open: boolean) => void;
  isSaving: boolean;
  /** Saves the minimum, already in usage units. */
  onSave: (item: InventoryItem, minStock: number) => void;
}

/**
 * The dialog that adjusts the minimum of one ingredient.
 *
 * The owner thinks in **purchase units** ("2 kg"), because that is how the
 * business buys. The stock is counted in usage units, so the number that
 * travels to the server is converted here: the owner writes 2 and the
 * backend receives 2000 grams.
 *
 * The suggestion fills the field instead of saving, so the owner sees the
 * number before it counts.
 */
export function MinStockDialog({
  item,
  onOpenChange,
  isSaving,
  onSave,
}: MinStockDialogProps) {
  return (
    <FormDialog
      open={item !== null}
      onOpenChange={onOpenChange}
      title="Ajustar mínimo"
      description={item?.name}
      footer={null}
    >
      {/* Keyed by ingredient: the field starts from its minimum every time. */}
      {item && (
        <MinStockForm
          key={item.id}
          item={item}
          isSaving={isSaving}
          onCancel={() => onOpenChange(false)}
          onSave={onSave}
        />
      )}
    </FormDialog>
  );
}

function MinStockForm({
  item,
  isSaving,
  onCancel,
  onSave,
}: {
  item: InventoryItem;
  isSaving: boolean;
  onCancel: () => void;
  onSave: MinStockDialogProps['onSave'];
}) {
  const inputId = useId();
  const factor = item.conversionFactor || 1;
  const unit = INGREDIENT_UNIT_LABELS[item.purchaseUnit];
  const [value, setValue] = useState(item.minStock / factor);

  const suggested = item.suggestedMinStock / factor;
  const suggestionDiffers =
    item.suggestedMinStock > 0 && item.suggestedMinStock !== item.minStock;
  const valid = Number.isFinite(value) && value >= 0;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!valid) return;
    onSave(item, value * factor);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Stock actual</dt>
        <dd>{`${formatQuantity(item.stockInPurchaseUnits)} ${unit}`}</dd>
        <dt className="text-muted-foreground">Mínimo actual</dt>
        <dd>
          {item.minStock > 0
            ? `${formatQuantity(item.minStock / factor)} ${unit}`
            : 'Sin mínimo'}
        </dd>
      </dl>

      <div className="space-y-1">
        <Label htmlFor={inputId}>{`Nuevo mínimo (${unit})`}</Label>
        <NumberInput
          id={inputId}
          min={0}
          step="any"
          inputMode="decimal"
          required
          value={value}
          onValueChange={setValue}
          disabled={isSaving}
        />
        <p className="text-xs text-muted-foreground">
          Cuando el stock baja de este número, el insumo entra en la lista de
          compras. Con 0 no se avisa.
        </p>
      </div>

      {suggestionDiffers && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/50 p-3 text-sm">
          <p>
            Sugerido según el consumo de los últimos 30 días:{' '}
            <span className="font-medium">{`${formatQuantity(suggested)} ${unit}`}</span>
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setValue(suggested)}
            disabled={isSaving}
          >
            <Sparkles aria-hidden="true" />
            Usar
          </Button>
        </div>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isSaving}
        >
          <X aria-hidden="true" />
          Cancelar
        </Button>
        <Button type="submit" disabled={isSaving || !valid}>
          <Save aria-hidden="true" />
          {isSaving ? 'Guardando…' : 'Guardar mínimo'}
        </Button>
      </div>
    </form>
  );
}
