import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDate,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

/** One line of the count: what the owner counted of one ingredient. */
export class CountLineDto {
  @IsUUID('4', { message: 'El insumo no es válido' })
  ingredientId!: string;

  @IsNumber({}, { message: 'La cantidad contada debe ser un número' })
  @Min(0, {
    message: 'La cantidad contada debe ser un número igual o mayor que 0',
  })
  countedQuantity!: number;
}

/**
 * A physical count of the store.
 *
 * The owner counts what is in the shelves and the system compares it with
 * what it believed: every difference becomes an adjustment.
 */
export class CreateCountDto {
  /** The day of the count. It is now, when the client does not say. */
  @IsOptional()
  @Type(() => Date)
  @IsDate({ message: 'La fecha del conteo no es válida' })
  countedAt?: Date;

  @IsOptional()
  @IsString({ message: 'Las notas deben ser un texto' })
  @MaxLength(1000, { message: 'Las notas son demasiado largas' })
  notes?: string;

  /**
   * The ingredients that were counted.
   *
   * The nested DTO needs `@Type` and `@ValidateNested`: with `whitelist: true`
   * the pipe drops the fields it does not know, and without them the lines
   * arrive empty without a word.
   */
  @IsArray({ message: 'El conteo debe tener una lista de insumos' })
  @ArrayMinSize(1, { message: 'Cuenta al menos un insumo' })
  @ValidateNested({ each: true })
  @Type(() => CountLineDto)
  lines!: CountLineDto[];
}
