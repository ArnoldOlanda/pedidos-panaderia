import { IsNumber, Min } from 'class-validator';

/**
 * The minimum the owner wants of an ingredient.
 *
 * It is a quantity of usage units: the same unit the stock is counted in.
 */
export class UpdateMinStockDto {
  @IsNumber()
  @Min(0, { message: 'el mínimo no puede ser negativo' })
  minStock!: number;
}
