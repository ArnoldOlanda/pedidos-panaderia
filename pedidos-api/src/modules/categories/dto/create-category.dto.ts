import { IsInt, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';

/**
 * The registration of a category.
 *
 * The name is the identity of the category and it is mandatory. The slug
 * is not asked: it is derived from the name.
 */
export class CreateCategoryDto {
  @IsString({ message: 'El nombre de la categoría es obligatorio' })
  @MinLength(1, { message: 'El nombre de la categoría es obligatorio' })
  @MaxLength(80, { message: 'El nombre de la categoría es demasiado largo' })
  name!: string;

  /**
   * The place of the category in the catalog.
   *
   * It is optional: a category that does not say where it goes goes last.
   */
  @IsOptional()
  @IsInt({ message: 'El orden de la categoría debe ser un número' })
  @Min(0, { message: 'El orden de la categoría no puede ser negativo' })
  position?: number;
}
