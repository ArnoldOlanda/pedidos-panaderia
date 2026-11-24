import { useEffect, useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { formatQuantity, INGREDIENT_UNIT_LABELS } from '@/lib/ingredients';
import type { InventoryItem } from '@/lib/inventory';
import { ActionButton } from '@/components/records/action-button';
import { Input } from '@/components/ui/input';

/**
 * The minimum of one ingredient, as the owner writes it.
 *
 * The owner thinks in **purchase units** ("2 kg"), because that is how the
 * business buys. The stock is counted in usage units, so the number that
 * travels to the server is converted here: the owner writes 2 and the
 * backend receives 2000 grams.
 */
interface MinStockEditorProps {
  item: InventoryItem;
  /** Saves the minimum, already in usage units. */
  onSave: (minStock: number) => void;
  isSaving: boolean;
}

export function MinStockEditor({ item, onSave, isSaving }: MinStockEditorProps) {
  const factor = item.conversionFactor || 1;
  const [value, setValue] = useState(() =>
    formatQuantity(item.minStock / factor),
  );

  // The row can change under the editor (a reload of the inventory): the
  // field follows the ingredient it belongs to.
  useEffect(() => {
    setValue(formatQuantity(item.minStock / factor));
  }, [item.id, item.minStock, factor]);

  const save = () => {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount < 0) return;
    onSave(amount * factor);
  };

  const suggestionDiffers =
    item.suggestedMinStock > 0 && item.suggestedMinStock !== item.minStock;

  return (
    <div className="flex items-center justify-end gap-1">
      <label className="sr-only" htmlFor={`min-stock-${item.id}`}>
        {`Mínimo de ${item.name} en ${INGREDIENT_UNIT_LABELS[item.purchaseUnit]}`}
      </label>
      <Input
        id={`min-stock-${item.id}`}
        type="number"
        min={0}
        step="any"
        inputMode="decimal"
        className="w-24 text-right"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') save();
        }}
        disabled={isSaving}
      />
      <span className="text-sm text-muted-foreground">
        {INGREDIENT_UNIT_LABELS[item.purchaseUnit]}
      </span>
      {suggestionDiffers && (
        <ActionButton
          label="Usar el mínimo sugerido"
          icon={Sparkles}
          onClick={() => onSave(item.suggestedMinStock)}
          disabled={isSaving}
        />
      )}
      <ActionButton
        label="Guardar el mínimo"
        icon={Check}
        onClick={save}
        disabled={isSaving}
      />
    </div>
  );
}
