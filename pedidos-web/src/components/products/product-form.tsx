import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useRecipes } from '../../hooks/use-recipes';
import type { PublishProductInput } from '../../hooks/use-products';
import { formatPrice } from '@/lib/format';
import type { Recipe } from '@/lib/recipes';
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
import { ProductDescriptionField } from './product-description-field';
import { ProductPhotoPicker } from './product-photo-picker';
import { CategoryPicker } from './category-picker';

/**
 * What a product needs to enter the catalog.
 *
 * The photograph and the description are optional: a product without a
 * photograph shows the mark of the bakery, and a product without a
 * description shows only its name and its price.
 */
export interface CatalogProductInput extends PublishProductInput {
  /** The photograph of the product, when it has one. */
  imageUrl?: string;
  /** What the product is, in words. */
  description?: string;
}

interface ProductFormProps {
  formId: string;
  idPrefix: string;
  serverError: string | null;
  publishErrorStatus: number | null;
  isSubmitting: boolean;
  onSubmit: (input: CatalogProductInput) => void;
}

/**
 * Product fields for the create flow. The form owns its state and its
 * `<form onSubmit>`, and renders fields only: the submit and cancel buttons
 * live in the surrounding dialog footer and reach the form through the native
 * `form={formId}` attribute, which is why the form carries an `id`.
 *
 * The price is not asked: it comes from the recipe, which already knows the
 * cost of the ingredients, the labour and the utility. The form shows what the
 * product is going to cost and how much it is going to earn, so the person
 * adding it knows what they are adding.
 *
 * The photograph and the description are asked here too, in the same shape
 * the ficha editor uses: the catalog is what the buyer reads, and a product
 * enters it complete.
 *
 * It also owns the 404 recovery the page used to own: once the selection is
 * local state, only this component can clear it when the server reports the
 * recipe no longer exists.
 */
export function ProductForm({
  formId,
  idPrefix,
  serverError,
  publishErrorStatus,
  isSubmitting,
  onSubmit,
}: ProductFormProps) {
  const recipesQuery = useRecipes();

  const [recipeId, setRecipeId] = useState('');
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  // A 404 means the selected recipe disappeared between load and submit. The
  // selection is internal state now, so the reset lives here rather than on
  // the page that used to own `recipeId`.
  useEffect(() => {
    if (publishErrorStatus === 404) {
      setRecipeId('');
    }
  }, [publishErrorStatus]);

  const selectedRecipe: Recipe | undefined = recipesQuery.data?.find(
    (r) => r.id === recipeId,
  );

  const validate = (): string | null => {
    if (!recipeId.trim()) return 'Selecciona una receta';
    const trimmedName = name.trim();
    if (trimmedName.length < 1 || trimmedName.length > 200) {
      return 'El nombre debe tener entre 1 y 200 caracteres';
    }
    if (photoError) return photoError;
    if (!selectedRecipe) return 'La receta seleccionada ya no existe';
    // A recipe without a price cannot become a product: the price of the
    // product is the price of the recipe.
    if (!Number.isFinite(selectedRecipe.suggestedPrice) || selectedRecipe.suggestedPrice <= 0) {
      return 'La receta no trae un precio válido: el producto no se puede agregar al catálogo';
    }
    return null;
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError(null);

    const v = validate();
    if (v) {
      setValidationError(v);
      return;
    }

    const trimmedDescription = description.trim();
    const input: CatalogProductInput = {
      recipeId,
      name: name.trim(),
      ...(imageUrl ? { imageUrl } : {}),
      ...(trimmedDescription ? { description: trimmedDescription } : {}),
      ...(categoryId ? { categoryId } : {}),
    };

    onSubmit(input);
  };

  return (
    <form id={formId} onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-recipe`}>Receta</Label>
        <Select required value={recipeId} onValueChange={setRecipeId}>
          <SelectTrigger id={`${idPrefix}-recipe`} className="w-full">
            <SelectValue placeholder="Selecciona una receta" />
          </SelectTrigger>
          <SelectContent>
            {recipesQuery.data?.map((r) => (
              <SelectItem key={r.id} value={r.id}>
                {r.name} · sugerido {formatPrice(r.suggestedPrice)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Link
          to="/admin/recipes"
          className="inline-block text-xs font-medium text-primary hover:underline"
        >
          Gestionar recetas →
        </Link>
      </div>

      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-name`}>Nombre del producto</Label>
        <Input
          id={`${idPrefix}-name`}
          type="text"
          maxLength={200}
          minLength={1}
          placeholder="Pan de yema (docena)"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      {/* The group the product belongs to. It is optional: a product can be
          published without a category and join one later. */}
      <CategoryPicker
        idPrefix={idPrefix}
        value={categoryId}
        onChange={setCategoryId}
      />

      <ProductPhotoPicker
        value={imageUrl}
        onChange={setImageUrl}
        fallbackName={name.trim() || 'Producto'}
        onErrorChange={setPhotoError}
      />

      <ProductDescriptionField
        idPrefix={idPrefix}
        value={description}
        onChange={setDescription}
      />

      {/* What the product is going to cost and how much it is going to earn.
          It comes from the recipe: the price is not typed by hand. */}
      {selectedRecipe && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-xl bg-muted/50 p-3 text-sm">
          <dt className="text-muted-foreground">Costo</dt>
          <dd>{formatPrice(selectedRecipe.totalCost)}</dd>
          <dt className="text-muted-foreground">Precio de venta</dt>
          <dd className="font-medium text-primary">
            {formatPrice(selectedRecipe.suggestedPrice)}
          </dd>
          <dt className="text-muted-foreground">Ganancia</dt>
          <dd>
            {formatPrice(selectedRecipe.suggestedPrice - selectedRecipe.totalCost)}
          </dd>
        </dl>
      )}

      {validationError && (
        <p className="text-sm text-destructive" role="alert">
          {validationError}
        </p>
      )}

      {serverError && (() => {
        if (publishErrorStatus === 403) {
          return (
            <Alert>
              <AlertTitle>Solo el equipo del negocio puede agregar productos al catálogo.</AlertTitle>
              <AlertDescription>
                <Link
                  to="/catalog"
                  className="mt-2 inline-block text-sm font-medium text-primary hover:underline"
                >
                  Volver al catálogo →
                </Link>
              </AlertDescription>
            </Alert>
          );
        }
        if (publishErrorStatus === 404) {
          return (
            <Alert variant="destructive">
              <AlertTitle>La receta seleccionada ya no existe.</AlertTitle>
            </Alert>
          );
        }
        if (publishErrorStatus === 409) {
          return (
            <Alert variant="destructive">
              <AlertTitle>{serverError}</AlertTitle>
              <AlertDescription>
                <Button type="submit" variant="outline" disabled={isSubmitting}>
                  Reintentar
                </Button>
              </AlertDescription>
            </Alert>
          );
        }
        return (
          <Alert variant="destructive">
            <AlertTitle>{serverError}</AlertTitle>
          </Alert>
        );
      })()}
    </form>
  );
}
