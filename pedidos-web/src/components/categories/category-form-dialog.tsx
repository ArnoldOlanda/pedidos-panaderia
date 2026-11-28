import { useEffect, useId, useState } from 'react';
import { Save, X } from 'lucide-react';
import type { CategoryView } from '@/lib/categories';
import { FormDialog } from '@/components/records/form-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export interface CategoryFormValues {
  name: string;
  /** The place of the category in the catalog. */
  position: number;
}

interface CategoryFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'create' | 'edit';
  /** The category being edited, or null when the dialog creates one. */
  category?: CategoryView | null;
  isSubmitting: boolean;
  /** A message of the server: the category could not be saved. */
  serverError?: string | null;
  onSubmit: (values: CategoryFormValues) => void;
}

/**
 * The dialog that creates or edits a category.
 *
 * The same dialog serves the two flows, so they cannot drift apart: only
 * the title, the button and the fields that come filled change.
 *
 * The slug is not asked: the server derives it from the name.
 */
export function CategoryFormDialog({
  open,
  onOpenChange,
  mode,
  category,
  isSubmitting,
  serverError,
  onSubmit,
}: CategoryFormDialogProps) {
  const formId = useId();

  const [name, setName] = useState('');
  const [position, setPosition] = useState('0');
  const [clientError, setClientError] = useState<string | null>(null);

  // Every open starts from the values of the category being edited (or from
  // an empty form when it creates one): the data of another category does
  // not leak into this one.
  useEffect(() => {
    if (!open) return;
    setName(category?.name ?? '');
    setPosition(String(category?.position ?? 0));
    setClientError(null);
  }, [open, category]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setClientError(null);

    const trimmedName = name.trim();
    if (trimmedName.length < 1 || trimmedName.length > 80) {
      setClientError('El nombre debe tener entre 1 y 80 caracteres');
      return;
    }

    const parsedPosition = Number.parseInt(position, 10);
    if (!Number.isFinite(parsedPosition) || parsedPosition < 0) {
      setClientError('El orden debe ser un número que no sea negativo');
      return;
    }

    onSubmit({ name: trimmedName, position: parsedPosition });
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={mode === 'create' ? 'Agregar categoría' : 'Editar categoría'}
      description="La categoría agrupa los productos del catálogo. El orden decide en qué sección aparece cada grupo."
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
              ? 'Guardando…'
              : mode === 'create'
                ? 'Agregar categoría'
                : 'Guardar cambios'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1">
          <Label htmlFor="category-name">Nombre</Label>
          <Input
            id="category-name"
            type="text"
            maxLength={80}
            placeholder="Panadería"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>

        <div className="space-y-1">
          <Label htmlFor="category-position">Orden</Label>
          <Input
            id="category-position"
            type="number"
            min={0}
            step={1}
            value={position}
            onChange={(event) => setPosition(event.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            El número más bajo aparece primero en el catálogo.
          </p>
        </div>

        {clientError && (
          <p className="text-sm text-destructive" role="alert">
            {clientError}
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
