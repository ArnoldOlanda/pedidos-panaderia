import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * The change of a supplier.
 *
 * Every field is optional: what is not sent stays as it is. The phone and
 * the notes accept `null`, which clears them.
 */
export class UpdateSupplierDto {
  @IsOptional()
  @IsString({ message: 'El nombre del proveedor debe ser un texto' })
  @MinLength(1, { message: 'El nombre del proveedor es obligatorio' })
  @MaxLength(120, { message: 'El nombre del proveedor es demasiado largo' })
  name?: string;

  @IsOptional()
  @IsString({ message: 'El teléfono debe ser un texto' })
  @MaxLength(30, { message: 'El teléfono es demasiado largo' })
  phone?: string | null;

  @IsOptional()
  @IsString({ message: 'Las notas deben ser un texto' })
  @MaxLength(1000, { message: 'Las notas son demasiado largas' })
  notes?: string | null;
}
