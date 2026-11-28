import { useEffect, useId, useState, type FormEvent } from 'react';
import { Save, X } from 'lucide-react';
import { FormDialog } from '@/components/records/form-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { ProductListingValues } from '@/hooks/use-products';
import type { PanelProduct } from '@/lib/products';
import { ProductDescriptionField } from './product-description-field';
import { isValidImageUrl, ProductPhotoPicker } from './product-photo-picker';
import { CategoryPicker } from './category-picker';

interface ProductListingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The product whose listing is being edited, or `null` when there is none. */
  product: PanelProduct | null;
  isSubmitting: boolean;
  serverError: string | null;
  onSubmit: (input: ProductListingValues) => void;
}

/**
 * The listing of a product: its name, its photograph and its description.
 *
 * It is the sheet the buyer reads in the catalog, so all three live here:
 * the name says what it is, the photograph shows it and the description
 * explains it. The price is not here: it comes from the recipe, and the
 * visibility has its own controls in the panel.
 *
 * The dialog is mounted once and reused for every product of the panel, so
 * every open starts from the values the product has right now.
 */
export function ProductListingDialog({
  open,
  onOpenChange,
  product,
  isSubmitting,
  serverError,
  onSubmit,
}: ProductListingDialogProps) {
  const formId = useId();
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(product?.name ?? '');
    setCategoryId(product?.category?.id ?? null);
    setImageUrl(product?.imageUrl ?? null);
    setDescription(product?.description ?? '');
    setPhotoError(null);
    setValidationError(null);
  }, [open, product]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError(null);

    const trimmedName = name.trim();
    if (trimmedName.length < 1 || trimmedName.length > 200) {
      setValidationError('El nombre debe tener entre 1 y 200 caracteres');
      return;
    }

    const trimmedDescription = description.trim();
    if (trimmedDescription.length > 1000) {
      setValidationError('La descripción es demasiado larga');
      return;
    }

    if (photoError) {
      setValidationError(photoError);
      return;
    }

    if (imageUrl !== null && !isValidImageUrl(imageUrl)) {
      setValidationError('La dirección de la foto no es válida');
      return;
    }

    // The server refuses a request without changes: the dialog says it here,
    // before the request goes out.
    const currentDescription = product?.description ?? '';
    const currentCategoryId = product?.category?.id ?? null;
    const hasChanges =
      trimmedName !== (product?.name ?? '') ||
      imageUrl !== (product?.imageUrl ?? null) ||
      trimmedDescription !== currentDescription ||
      categoryId !== currentCategoryId;
    if (!hasChanges) {
      setValidationError(
        'No hay cambios: edita el nombre, la foto, la descripción o la categoría',
      );
      return;
    }

    onSubmit({
      name: trimmedName,
      imageUrl,
      // An empty description clears the one the product had.
      description: trimmedDescription.length > 0 ? trimmedDescription : null,
      // A null category takes the group away.
      categoryId,
    });
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Ficha del producto"
      description="El nombre, la foto y la descripción son lo que ve el comprador en el catálogo."
      size="lg"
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
            {isSubmitting ? 'Guardando…' : 'Guardar ficha'}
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

        <ProductPhotoPicker
          value={imageUrl}
          onChange={setImageUrl}
          fallbackName={name.trim() || product?.name || 'Producto'}
          onErrorChange={setPhotoError}
        />

        {/* The group the product belongs to. It is optional: "Sin categoría"
            is a normal state for a product. */}
        <CategoryPicker
          idPrefix="vendor-product"
          value={categoryId}
          onChange={setCategoryId}
        />

        <ProductDescriptionField
          idPrefix="vendor-product"
          value={description}
          onChange={setDescription}
        />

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
