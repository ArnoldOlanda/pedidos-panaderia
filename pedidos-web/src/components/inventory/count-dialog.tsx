import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { formatQuantity, INGREDIENT_UNIT_LABELS } from '@/lib/ingredients';
import type { InventoryItem } from '@/lib/inventory';
import { FormDialog } from '@/components/records/form-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

interface CountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The ingredients of the business, with the stock the system believes. */
  items: InventoryItem[];
  isSubmitting: boolean;
  /** A message of the server: the count could not be registered. */
  serverError?: string | null;
  onSubmit: (input: {
    notes?: string;
    lines: { ingredientId: string; countedQuantity: number }[];
  }) => void;
}

/**
 * The dialog of the physical count of the store.
 *
 * The owner counts every ingredient and the system compares it with what it
 * believed: only the lines that differ are sent, so the ledger gets the
 * adjustments and not a list of zeroes.
 *
 * The counted quantity is written in the **purchase unit** of the ingredient
 * ("2 kg"), because that is how the business thinks; the dialog converts it
 * to the usage units the backend counts in.
 */
export function CountDialog({
  open,
  onOpenChange,
  items,
  isSubmitting,
  serverError,
  onSubmit,
}: CountDialogProps) {
  const formId = useId();
  const [counted, setCounted] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [clientError, setClientError] = useState<string | null>(null);

  // Every open starts with the stock the system believes: the owner only
  // writes what is different.
  useEffect(() => {
    if (!open) return;
    setCounted({});
    setNotes('');
    setClientError(null);
  }, [open]);

  const lines = useMemo(
    () =>
      items.map((item) => {
        const factor = item.conversionFactor || 1;
        const value = counted[item.id];
        const amount =
          value === undefined ? item.stockInPurchaseUnits : Number(value);
        return {
          item,
          factor,
          amount: Number.isFinite(amount) ? amount : 0,
          changed: value !== undefined && Number(value) !== item.stockInPurchaseUnits,
        };
      }),
    [items, counted],
  );

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setClientError(null);

    for (const line of lines) {
      if (!Number.isFinite(line.amount) || line.amount < 0) {
        setClientError('Las cantidades contadas deben ser números mayores o iguales que 0');
        return;
      }
    }

    const changed = lines.filter((line) => line.changed);
    if (changed.length === 0) {
      setClientError('No hay diferencias entre lo contado y lo que dice el sistema');
      return;
    }

    onSubmit({
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      lines: changed.map((line) => ({
        ingredientId: line.item.id,
        // The backend counts in usage units.
        countedQuantity: line.amount * line.factor,
      })),
    });
  };

  const error = clientError ?? serverError ?? '';

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Conteo físico"
      description="Cuenta lo que hay en la bodega: el sistema ajusta la diferencia de cada insumo."
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
          >
            Cerrar
          </Button>
          <Button type="submit" form={formId} disabled={isSubmitting}>
            {isSubmitting ? 'Registrando…' : 'Registrar conteo'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        <ul className="space-y-3">
          {lines.map((line) => (
            <li
              key={line.item.id}
              className="grid grid-cols-[1fr_auto] items-end gap-3"
            >
              <div className="space-y-1">
                <Label htmlFor={`count-${line.item.id}`}>
                  {line.item.name}
                </Label>
                <p className="text-xs text-muted-foreground">
                  {`El sistema dice ${formatQuantity(line.item.stockInPurchaseUnits)} ${INGREDIENT_UNIT_LABELS[line.item.purchaseUnit]}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Input
                  id={`count-${line.item.id}`}
                  type="number"
                  min={0}
                  step="any"
                  inputMode="decimal"
                  className="w-28 text-right"
                  placeholder={formatQuantity(line.item.stockInPurchaseUnits)}
                  value={counted[line.item.id] ?? ''}
                  onChange={(event) =>
                    setCounted((current) => ({
                      ...current,
                      [line.item.id]: event.target.value,
                    }))
                  }
                />
                <span className="text-sm text-muted-foreground">
                  {INGREDIENT_UNIT_LABELS[line.item.purchaseUnit]}
                </span>
              </div>
            </li>
          ))}
        </ul>

        <div className="space-y-1">
          <Label htmlFor="count-notes">Notas (opcional)</Label>
          <Textarea
            id="count-notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Cómo se hizo el conteo"
          />
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertTitle>No pudimos registrar el conteo</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </form>
    </FormDialog>
  );
}
