import { useEffect, useId, useState } from 'react';
import { Save, X } from 'lucide-react';
import type { SupplierView } from '@/lib/purchases';
import { FormDialog } from '@/components/records/form-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

export interface SupplierFormValues {
  name: string;
  phone: string;
  notes: string;
}

interface SupplierFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'create' | 'edit';
  /** The supplier being edited, or null when the dialog creates one. */
  supplier?: SupplierView | null;
  isSubmitting: boolean;
  /** A message of the client: the form itself found the problem. */
  validationError?: string | null;
  /** A message of the server: the supplier could not be saved. */
  serverError?: string | null;
  onSubmit: (values: SupplierFormValues) => void;
}

/**
 * The dialog that creates or edits a supplier of the catalogue.
 *
 * The same dialog serves the two flows, so they cannot drift apart: only the
 * title, the button and the fields that come filled change.
 */
export function SupplierFormDialog({
  open,
  onOpenChange,
  mode,
  supplier,
  isSubmitting,
  validationError,
  serverError,
  onSubmit,
}: SupplierFormDialogProps) {
  const formId = useId();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [clientError, setClientError] = useState<string | null>(null);

  // Every open starts from the values of the supplier being edited (or from
  // an empty form when it creates one): the data of another supplier does
  // not leak into this one.
  useEffect(() => {
    if (!open) return;
    setName(supplier?.name ?? '');
    setPhone(supplier?.phone ?? '');
    setNotes(supplier?.notes ?? '');
    setClientError(null);
  }, [open, supplier]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setClientError(null);
    if (name.trim().length < 1 || name.trim().length > 150) {
      setClientError('El nombre debe tener entre 1 y 150 caracteres');
      return;
    }
    onSubmit({ name: name.trim(), phone: phone.trim(), notes: notes.trim() });
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={mode === 'create' ? 'Agregar proveedor' : 'Editar proveedor'}
      description="El nombre del proveedor identifica al que vende. El teléfono y las notas son opcionales."
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
          >
            <X aria-hidden="true" />
            Cerrar
          </Button>
          <Button type="submit" form={formId} disabled={isSubmitting}>
            <Save aria-hidden="true" />
            {isSubmitting
              ? mode === 'create'
                ? 'Guardando…'
                : 'Guardando…'
              : mode === 'create'
                ? 'Agregar proveedor'
                : 'Guardar cambios'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1">
          <Label htmlFor="supplier-name">Nombre</Label>
          <Input
            id="supplier-name"
            type="text"
            maxLength={150}
            placeholder="Molinos del Sur"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>

        <div className="space-y-1">
          <Label htmlFor="supplier-phone">Teléfono (opcional)</Label>
          <Input
            id="supplier-phone"
            type="text"
            maxLength={32}
            placeholder="999 999 999"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
        </div>

        <div className="space-y-1">
          <Label htmlFor="supplier-notes">Notas (opcional)</Label>
          <Textarea
            id="supplier-notes"
            maxLength={500}
            placeholder="Venta los lunes por la mañana"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </div>

        {clientError && (
          <p className="text-sm text-destructive" role="alert">
            {clientError}
          </p>
        )}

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
    </FormDialog>
  );
}
