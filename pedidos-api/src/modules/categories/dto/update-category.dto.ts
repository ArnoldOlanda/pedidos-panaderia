import { IsInt, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';

/**
 * The change of a category.
 *
 * Every field is optional: what is not sent stays as it is. The slug is
 * not asked either: it follows the name.
 */
export class UpdateCategoryDto {
  @IsOptional()
  @IsString({ message: 'El nombre de la categoría debe ser un texto' })
  @MinLength(1, { message: 'El nombre de la categoría es obligatorio' })
  @MaxLength(80, { message: 'El nombre de la categoría es demasiado largo' })
  name?: string;

  @IsOptional()
  @IsInt({ message: 'El orden de la categoría debe ser un número' })
  @Min(0, { message: 'El orden de la categoría no puede ser negativo' })
  position?: number;
}
