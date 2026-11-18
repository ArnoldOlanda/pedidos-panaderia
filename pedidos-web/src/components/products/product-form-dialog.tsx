import { useId } from 'react';
import { Send, X } from 'lucide-react';
import type { PublishProductInput } from '../../hooks/use-publish-product';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/records/form-dialog';
import { ProductForm } from './product-form';

interface ProductFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  size?: 'default' | 'lg';
  description?: string;
  isSubmitting: boolean;
  serverError: string | null;
  publishErrorStatus: number | null;
  onSubmit: (input: PublishProductInput) => void;
}

/**
 * Dialog for the products create flow. The products page has no edit mode
 * (renaming has its own dialog), so there is no `mode` prop: this is the only
 * flow the page gets here.
 *
 * `idPrefix` stays a deterministic literal instead of the `useId()` value so
 * the field ids (`#vendor-products-name`) stay stable and meaningful while
 * debugging. `formId` is a separate concern: it only links the footer submit
 * button to the form, so it can be the unique `useId()` value.
 */
export function ProductFormDialog({
  open,
  onOpenChange,
  size = 'lg',
  description,
  isSubmitting,
  serverError,
  publishErrorStatus,
  onSubmit,
}: ProductFormDialogProps) {
  const formId = useId();

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Publicar nuevo producto"
      description={
        description ??
        'Elige la receta y el nombre: el precio sale de la receta, no se escribe a mano.'
      }
      size={size}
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
            <Send aria-hidden="true" />
            {isSubmitting ? 'Publicando…' : 'Publicar producto'}
          </Button>
        </div>
      }
    >
      <ProductForm
        formId={formId}
        idPrefix="vendor-products"
        serverError={serverError}
        publishErrorStatus={publishErrorStatus}
        isSubmitting={isSubmitting}
        onSubmit={onSubmit}
      />
    </FormDialog>
  );
}
