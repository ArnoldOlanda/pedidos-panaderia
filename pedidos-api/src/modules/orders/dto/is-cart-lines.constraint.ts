import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

/**
 * The lines of the cart have to be objects.
 *
 * Without this, a body like `{"items": "hola"}` makes the pipe answer with
 * the message of class-validator in English ("each value in nested property
 * items must be either object or array"). The buyer reads Spanish.
 */
@ValidatorConstraint({ name: 'isCartLines', async: false })
export class IsCartLinesConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    if (!Array.isArray(value)) return true;
    return value.every(
      (line) => typeof line === 'object' && line !== null && !Array.isArray(line),
    );
  }

  defaultMessage(args: ValidationArguments): string {
    return args.constraints[0] ?? 'Cada línea del carrito tiene que ser un producto';
  }
}

/** Registers the check of the lines of the cart. */
export function IsCartLines(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      target: object.constructor,
      propertyName,
      options: validationOptions,
      constraints: [validationOptions?.message],
      validator: IsCartLinesConstraint,
    });
  };
}
