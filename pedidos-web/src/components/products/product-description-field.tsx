import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

/** The longest description the server accepts. */
export const DESCRIPTION_MAX_LENGTH = 1000;

interface ProductDescriptionFieldProps {
  idPrefix: string;
  value: string;
  onChange: (value: string) => void;
}

/**
 * The description of a product: plain text, with the counter that says how
 * much is left.
 *
 * The limit is the one of the server, so the field stops the text before the
 * request and the counter tells where it is.
 */
export function ProductDescriptionField({
  idPrefix,
  value,
  onChange,
}: ProductDescriptionFieldProps) {
  const fieldId = `${idPrefix}-description`;
  const remaining = DESCRIPTION_MAX_LENGTH - value.length;

  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={fieldId}>Descripción</Label>
        <span className="text-xs text-muted-foreground">
          {value.length} / {DESCRIPTION_MAX_LENGTH}
        </span>
      </div>
      <Textarea
        id={fieldId}
        rows={4}
        maxLength={DESCRIPTION_MAX_LENGTH}
        placeholder="Qué es el producto: la masa, el relleno, el tamaño."
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <p className="text-xs text-muted-foreground">
        {remaining <= 0
          ? 'Llegaste al límite de la descripción.'
          : 'Es texto simple, sin formato.'}
      </p>
    </div>
  );
}
