import {
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

/**
 * The waste of an ingredient.
 *
 * The material that was thrown away leaves the store like a consumption, so
 * it has a real cost: what was lost is money that left the business.
 */
export class CreateWasteDto {
  @IsUUID('4', { message: 'El insumo no es válido' })
  ingredientId!: string;

  @IsNumber({}, { message: 'La cantidad debe ser un número' })
  @Min(0.000001, { message: 'La cantidad debe ser un número mayor que 0' })
  quantity!: number;

  /** Why it was thrown away: roto, derrame, vencido, otro. */
  @IsString({ message: 'El motivo debe ser un texto' })
  @MaxLength(60, { message: 'El motivo es demasiado largo' })
  reason!: string;

  @IsOptional()
  @IsString({ message: 'Las notas deben ser un texto' })
  @MaxLength(1000, { message: 'Las notas son demasiado largas' })
  notes?: string;
}
