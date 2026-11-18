import {
  IsEmpty,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

/**
 * The publication of a product.
 *
 * The price is **not** part of it: it comes from the recipe, which already
 * knows the cost of the ingredients, the IGV, the labour and the utility.
 */
export class CreateProductDto {
  @IsUUID()
  recipeId!: string;

  @IsString()
  @MinLength(1, { message: 'El nombre del producto es obligatorio' })
  @MaxLength(200, { message: 'El nombre del producto es demasiado largo' })
  name!: string;

  /**
   * The price is not accepted: it comes from the recipe.
   *
   * The property is declared only to refuse it with a clear message: a
   * client that still sends a price is told that the price is not typed by
   * hand, instead of having its price ignored in silence.
   */
  @IsEmpty({ message: 'El precio no se envía: sale de la receta' })
  price?: never;
}
