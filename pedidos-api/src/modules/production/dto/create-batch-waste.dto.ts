import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

/**
 * The production that was written off.
 *
 * The units of a batch that expired or fell are not sellable anymore.
 * Writing them off does not give the ingredients back (they were already
 * baked), but it does put a number on the loss.
 */
export class CreateBatchWasteDto {
  /** How many units are written off. */
  @IsInt({ message: 'La cantidad debe ser un número entero' })
  @Min(1, { message: 'La cantidad debe ser un número mayor que 0' })
  quantity!: number;

  /** Why they were thrown away: vencido, roto, otro. */
  @IsString({ message: 'El motivo debe ser un texto' })
  @MaxLength(60, { message: 'El motivo es demasiado largo' })
  reason!: string;

  @IsOptional()
  @IsString({ message: 'Las notas deben ser un texto' })
  @MaxLength(1000, { message: 'Las notas son demasiado largas' })
  notes?: string;
}
