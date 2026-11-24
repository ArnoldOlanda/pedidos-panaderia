import { useEffect, useId, useState, type FormEvent } from 'react';
import { toApiError } from '@/lib/api';
import type { Batch } from '@/lib/production';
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

/** Why the production is written off. */
export const BATCH_WASTE_REASONS = ['Vencido', 'Roto', 'Otro'] as const;

interface BatchWasteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The batch whose units are being written off. */
  batch: Batch | null;
  isSubmitting: boolean;
  /** A message of the server: the write-off could not be registered. */
  serverError?: string | null;
  onSubmit: (input: {
    quantity: number;
    reason: string;
    notes?: string;
  }) => void;
}

/**
 * The dialog that writes off the units of a batch.
 *
 * The units leave the shelf (they cannot be sold anymore) and the loss is
 * put in numbers: what those units really cost. The ingredients do not come
 * back: they were already baked.
 */
export function BatchWasteDialog({
  open,
  onOpenChange,
  batch,
  isSubmitting,
  serverError,
  onSubmit,
}: BatchWasteDialogProps) {
  const formId = useId();
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState<string>(BATCH_WASTE_REASONS[0]);
  const [notes, setNotes] = useState('');
  const [clientError, setClientError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuantity('');
    setReason(BATCH_WASTE_REASONS[0]);
    setNotes('');
    setClientError(null);
  }, [open, batch?.id]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setClientError(null);

    const units = Number(quantity);
    if (!Number.isInteger(units) || units < 1) {
      setClientError('La cantidad debe ser un número entero mayor que 0');
      return;
    }
    if (batch && units > batch.available) {
      setClientError(
        `El lote solo tiene ${batch.available} unidades libres`,
      );
      return;
    }

    onSubmit({
      quantity: units,
      reason,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    });
  };

  const error = clientError ?? serverError ?? '';

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Dar de baja unidades"
      description="Las unidades que se pierden no se pueden vender: la pérdida queda registrada con su costo real."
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
            {isSubmitting ? 'Registrando…' : 'Dar de baja'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        {batch && (
          <p className="text-sm text-muted-foreground">
            {`Lote del ${batch.productName}: ${batch.available} unidades libres`}
          </p>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="batch-waste-quantity">Unidades</Label>
            <Input
              id="batch-waste-quantity"
              type="number"
              min={1}
              step={1}
              inputMode="numeric"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="batch-waste-reason">Motivo</Label>
            <Select value={reason} onValueChange={setReason}>
              <SelectTrigger id="batch-waste-reason">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BATCH_WASTE_REASONS.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1">
          <Label htmlFor="batch-waste-notes">Notas (opcional)</Label>
          <Input
            id="batch-waste-notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Qué pasó, en pocas palabras"
          />
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertTitle>No pudimos dar de baja las unidades</AlertTitle>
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
export function batchWasteErrorMessage(err: unknown): string {
  const apiErr = toApiError(err);
  return apiErr.message || 'No pudimos dar de baja las unidades';
}
