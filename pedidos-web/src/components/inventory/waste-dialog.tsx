import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { toApiError } from '@/lib/api';
import { formatQuantity, INGREDIENT_UNIT_LABELS } from '@/lib/ingredients';
import type { InventoryItem } from '@/lib/inventory';
import { FormDialog } from '@/components/records/form-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

/** Radix does not accept an empty string as the value of an item. */
const EMPTY = '__none__';

/** Why the material is thrown away. */
export const WASTE_REASONS = ['Roto', 'Derrame', 'Vencido', 'Otro'] as const;

interface WasteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The ingredients of the business, with their stock. */
  items: InventoryItem[];
  isSubmitting: boolean;
  /** A message of the server: the waste could not be registered. */
  serverError?: string | null;
  /** The ingredient the dialog opens with, when it comes from a row. */
  defaultIngredientId?: string | null;
  onSubmit: (input: {
    ingredientId: string;
    quantity: number;
    reason: string;
    notes?: string;
  }) => void;
}

/**
 * The dialog that registers the waste of an ingredient.
 *
 * The quantity is written in the **purchase unit** of the ingredient ("2
 * kg"), because that is how the business thinks; the backend works in usage
 * units and the dialog converts.
 */
export function WasteDialog({
  open,
  onOpenChange,
  items,
  isSubmitting,
  serverError,
  defaultIngredientId,
  onSubmit,
}: WasteDialogProps) {
  const formId = useId();
  const [ingredientId, setIngredientId] = useState<string>(EMPTY);
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState<string>(WASTE_REASONS[0]);
  const [notes, setNotes] = useState('');
  const [clientError, setClientError] = useState<string | null>(null);

  // Every open starts from scratch: the waste that was registered does not
  // leave its data behind for the next one.
  useEffect(() => {
    if (!open) return;
    setIngredientId(defaultIngredientId ?? EMPTY);
    setQuantity('');
    setReason(WASTE_REASONS[0]);
    setNotes('');
    setClientError(null);
  }, [open, defaultIngredientId]);

  const item = useMemo(
    () => items.find((row) => row.id === ingredientId),
    [items, ingredientId],
  );
  const factor = item?.conversionFactor || 1;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setClientError(null);

    if (!item) {
      setClientError('Elige el insumo que se perdió');
      return;
    }
    const amount = Number(quantity);
    if (!Number.isFinite(amount) || amount <= 0) {
      setClientError('La cantidad debe ser un número mayor que 0');
      return;
    }

    onSubmit({
      ingredientId: item.id,
      // The backend counts in usage units.
      quantity: amount * factor,
      reason,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    });
  };

  const error = clientError ?? serverError ?? '';

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Registrar merma"
      description="El material que se pierde sale de la bodega y se registra con su costo real."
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
            {isSubmitting ? 'Registrando…' : 'Registrar merma'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1">
          <Label htmlFor="waste-ingredient">Insumo</Label>
          <Select value={ingredientId} onValueChange={setIngredientId}>
            <SelectTrigger id="waste-ingredient">
              <SelectValue placeholder="Elige el insumo" />
            </SelectTrigger>
            <SelectContent>
              {items.map((row) => (
                <SelectItem key={row.id} value={row.id}>
                  {row.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="waste-quantity">
              {`Cantidad${item ? ` (${INGREDIENT_UNIT_LABELS[item.purchaseUnit]})` : ''}`}
            </Label>
            <Input
              id="waste-quantity"
              type="number"
              min={0}
              step="any"
              inputMode="decimal"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              disabled={!item}
            />
            {item && (
              <p className="text-xs text-muted-foreground">
                {`En bodega: ${formatQuantity(item.stockInPurchaseUnits)} ${INGREDIENT_UNIT_LABELS[item.purchaseUnit]}`}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <Label htmlFor="waste-reason">Motivo</Label>
            <Select value={reason} onValueChange={setReason}>
              <SelectTrigger id="waste-reason">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WASTE_REASONS.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1">
          <Label htmlFor="waste-notes">Notas (opcional)</Label>
          <Textarea
            id="waste-notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Qué pasó, en pocas palabras"
          />
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertTitle>No pudimos registrar la merma</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </form>
    </FormDialog>
  );
}

/**
 * The message of a refusal of the server, as the person reads it.
 */
export function wasteErrorMessage(err: unknown): string {
  const apiErr = toApiError(err);
  return apiErr.message || 'No pudimos registrar la merma';
}
