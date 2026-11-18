import { FormEvent, useEffect, useId, useState } from 'react';
import { Save, X } from 'lucide-react';
import { FormDialog } from '@/components/records/form-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { PanelProduct } from '@/lib/products';

interface ProductRenameDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The product being renamed, or `null` when there is none. */
  product: PanelProduct | null;
  isSubmitting: boolean;
  serverError: string | null;
  onSubmit: (name: string) => void;
}

/**
 * Dialog to rename a product.
 *
 * Only the name moves: the price comes from the recipe and the visibility has
 * its own route.
 */
export function ProductRenameDialog({
  open,
  onOpenChange,
  product,
  isSubmitting,
  serverError,
  onSubmit,
}: ProductRenameDialogProps) {
  const formId = useId();
  const [name, setName] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  // Every open starts from the current name of the product: the dialog is
  // mounted once and reused for every product of the panel.
  useEffect(() => {
    if (!open) return;
    setName(product?.name ?? '');
    setValidationError(null);
  }, [open, product]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError(null);
    const trimmed = name.trim();
    if (trimmed.length < 1 || trimmed.length > 200) {
      setValidationError('El nombre debe tener entre 1 y 200 caracteres');
      return;
    }
    onSubmit(trimmed);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Renombrar producto"
      description="El nombre del producto es el que ve el comprador en el catálogo."
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
          >
            <X aria-hidden="true" />
            Cancelar
          </Button>
          <Button type="submit" form={formId} disabled={isSubmitting}>
            <Save aria-hidden="true" />
            {isSubmitting ? 'Guardando…' : 'Guardar'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1">
          <Label htmlFor="vendor-product-name">Nombre del producto</Label>
          <Input
            id="vendor-product-name"
            type="text"
            maxLength={200}
            minLength={1}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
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
    </FormDialog>
  );
}
