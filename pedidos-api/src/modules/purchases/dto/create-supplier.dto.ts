import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * A supplier of the catalog.
 *
 * The name is the identity of the supplier and it is mandatory. The phone
 * and the notes are optional, and `null` clears them: the panel sends
 * `null` when the person empties the field.
 */
export class CreateSupplierDto {
  @IsString({ message: 'El nombre del proveedor es obligatorio' })
  @MinLength(1, { message: 'El nombre del proveedor es obligatorio' })
  @MaxLength(120, { message: 'El nombre del proveedor es demasiado largo' })
  name!: string;

  @IsOptional()
  @IsString({ message: 'El teléfono debe ser un texto' })
  @MaxLength(30, { message: 'El teléfono es demasiado largo' })
  phone?: string | null;

  @IsOptional()
  @IsString({ message: 'Las notas deben ser un texto' })
  @MaxLength(1000, { message: 'Las notas son demasiado largas' })
  notes?: string | null;
}
