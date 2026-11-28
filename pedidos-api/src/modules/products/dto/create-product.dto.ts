import {
  IsEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { IsImageUrl } from './is-image-url.validator';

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
  /**
   * The photograph of the product, when it is published with one.
   *
   * It is optional: a product without a photograph shows the brand mark in
   * its place.
   */
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'La dirección de la foto es demasiado larga' })
  @IsImageUrl()
  imageUrl?: string;

  /** What the product is, in words. Plain text, not HTML. */
  @IsOptional()
  @IsString()
  @MaxLength(1000, { message: 'La descripción es demasiado larga' })
  description?: string;

  /**
   * The group the product belongs to.
   *
   * It is optional: a product can be published without a category and
   * join one later.
   */
  @IsOptional()
  @IsUUID('4', { message: 'La categoría no existe' })
  categoryId?: string;

  @IsEmpty({ message: 'El precio no se envía: sale de la receta' })
  price?: never;
}
