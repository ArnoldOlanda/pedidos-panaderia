import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';

/**
 * Whether the value is the address of a photograph.
 *
 * Two shapes are accepted:
 *
 * - an absolute address (`https://…` or `http://…`), which is a photograph
 *   the business already hosts somewhere;
 * - a path of the web's own public folder (`/photos/torta.webp`), which is
 *   one of the photographs the starter set serves.
 *
 * Anything else is refused: the value ends in the `src` of an `<img>`, and
 * a broken one shows a broken picture in the public view.
 */
export function IsImageUrl(options?: ValidationOptions) {
  return function (object: object, propertyName: string): void {
    registerDecorator({
      name: 'isImageUrl',
      target: object.constructor,
      propertyName,
      options,
      validator: {
        validate(value: unknown): boolean {
          if (typeof value !== 'string') return false;
          const trimmed = value.trim();
          if (trimmed.length === 0) return false;
          if (trimmed.startsWith('/')) {
            // A path of the public folder: no spaces and no scheme.
            return /^\/[^\s]*$/.test(trimmed);
          }
          try {
            const url = new URL(trimmed);
            return url.protocol === 'http:' || url.protocol === 'https:';
          } catch {
            return false;
          }
        },
        defaultMessage(args: ValidationArguments): string {
          return 'La dirección de la foto no es válida';
        },
      },
    });
  };
}
