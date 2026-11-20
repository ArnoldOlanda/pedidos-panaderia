import { useEffect, useId, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { STARTER_PHOTOS } from '@/lib/photos';
import { BrandMark } from '@/components/public/brand-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/**
 * Whether the value is the address of a photograph.
 *
 * It is the same rule the server applies with `IsImageUrl`, checked in the
 * browser so the person is told before the request is made:
 *
 * - an absolute address (`https://…` or `http://…`);
 * - a path of the public folder (`/photos/torta.webp`), without spaces.
 *
 * Anything else is refused: the value ends in the `src` of an `<img>`, and a
 * broken one shows a broken picture in the public view.
 */
export function isValidImageUrl(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0) return false;
  if (trimmed.startsWith('/')) {
    return /^\/[^\s]*$/.test(trimmed);
  }
  try {
    const url = new URL(trimmed);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

interface ProductPhotoPickerProps {
  /** The chosen photograph: its address, or `null` when there is none. */
  value: string | null;
  onChange: (value: string | null) => void;
  /** The name of the product, shown in the mark when there is no photograph. */
  fallbackName: string;
  /**
   * Tells the form that the address being written is not valid, so the form
   * can refuse to save while the text says something the server would refuse.
   */
  onErrorChange?: (error: string | null) => void;
}

/**
 * The photograph of a product: a frame of the starter set or an address of
 * the business.
 *
 * The set of arrival is what the panel offers out of the box; the text field
 * is for the photograph the business already has somewhere else. Both end in
 * the same thing: the address of the photograph, or nothing at all.
 *
 * The address is checked in the browser with the same rule the server uses,
 * so a wrong address is told here and not after the request.
 */
export function ProductPhotoPicker({
  value,
  onChange,
  fallbackName,
  onErrorChange,
}: ProductPhotoPickerProps) {
  const urlId = useId();
  const [text, setText] = useState(value ?? '');
  const [error, setError] = useState<string | null>(null);

  // The text follows the chosen photograph: picking a frame of the starter
  // set writes its address in the field, and clearing the field clears the
  // photograph.
  useEffect(() => {
    setText(value ?? '');
    setError(null);
    onErrorChange?.(null);
  }, [value, onErrorChange]);

  const handleTextChange = (next: string) => {
    setText(next);
    const trimmed = next.trim();

    if (trimmed.length === 0) {
      setError(null);
      onErrorChange?.(null);
      onChange(null);
      return;
    }

    if (!isValidImageUrl(trimmed)) {
      setError('La dirección de la foto no es válida');
      onErrorChange?.('La dirección de la foto no es válida');
      return;
    }

    setError(null);
    onErrorChange?.(null);
    onChange(trimmed);
  };

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <p className="text-sm font-medium">Foto</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {STARTER_PHOTOS.map((photo) => {
            const selected = value === photo.url;
            return (
              <button
                key={photo.url}
                type="button"
                aria-pressed={selected}
                onClick={() => onChange(photo.url)}
                className={`group overflow-hidden rounded-lg border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  selected
                    ? 'border-primary ring-2 ring-primary'
                    : 'border-border hover:border-primary/60'
                }`}
              >
                <img
                  src={photo.url}
                  alt={photo.alt}
                  className="aspect-[4/3] w-full object-cover"
                  loading="lazy"
                  decoding="async"
                />
                <span className="block px-2 py-1.5 text-xs text-muted-foreground">
                  {photo.alt}
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          Fotografías de arranque, con licencia libre. Sustitúyelas por las
          tuyas cuando quieras.
        </p>
      </div>

      <div className="space-y-1">
        <Label htmlFor={urlId}>O pega la dirección de tu foto</Label>
        <Input
          id={urlId}
          type="text"
          inputMode="url"
          placeholder="https://… o /photos/torta.webp"
          value={text}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${urlId}-error` : undefined}
          onChange={(event) => handleTextChange(event.target.value)}
        />
        {error && (
          <p id={`${urlId}-error`} className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        {value && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange(null)}
          >
            <ImageOff aria-hidden="true" />
            Quitar la foto
          </Button>
        )}
      </div>

      <div className="space-y-1">
        <p className="text-sm font-medium">Vista previa</p>
        <div className="aspect-[4/3] w-full max-w-xs overflow-hidden rounded-lg bg-muted">
          {value ? (
            <img
              src={value}
              alt={`Vista previa de la foto de ${fallbackName}`}
              className="h-full w-full object-cover"
              decoding="async"
            />
          ) : (
            <BrandMark name={fallbackName} />
          )}
        </div>
      </div>
    </div>
  );
}
