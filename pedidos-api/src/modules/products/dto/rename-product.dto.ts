import { IsString, MaxLength, MinLength } from 'class-validator';

/**
 * The new name of a product.
 *
 * Only the name moves: the price comes from the recipe and the visibility
 * has its own route.
 */
export class RenameProductDto {
  @IsString()
  @MinLength(1, { message: 'El nombre del producto es obligatorio' })
  @MaxLength(200, { message: 'El nombre del producto es demasiado largo' })
  name!: string;
}
