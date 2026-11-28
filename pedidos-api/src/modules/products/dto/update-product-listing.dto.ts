import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { IsImageUrl } from './is-image-url.validator';

/**
 * The listing of a product: its name, its photograph and its description.
 *
 * The three fields are optional: a request that sends none of them has
 * nothing to change, and the service refuses it.
 *
 * The photograph is a URL: either an absolute one (`https://…`) or one of
 * the photographs the web serves from its own public folder (`/photos/…`).
 * The description is plain text, not HTML.
 */
export class UpdateProductListingDto {
  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'El nombre del producto es obligatorio' })
  @MaxLength(200, { message: 'El nombre del producto es demasiado largo' })
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'La dirección de la foto es demasiado larga' })
  @IsImageUrl()
  imageUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000, { message: 'La descripción es demasiado larga' })
  description?: string;

  /**
   * The group the product belongs to.
   *
   * `null` takes the category away: the product stays in the catalog,
   * without a group.
   */
  @IsOptional()
  @IsUUID('4', { message: 'La categoría no existe' })
  categoryId?: string | null;
}
