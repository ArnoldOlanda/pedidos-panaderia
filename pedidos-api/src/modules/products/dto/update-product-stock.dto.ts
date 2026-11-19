import { IsBoolean } from 'class-validator';

/**
 * Whether the product is sold from its production batches.
 *
 * The control of the stock is per product: a cake is made in batches and
 * expires, a pack of napkins is not.
 */
export class UpdateProductStockDto {
  @IsBoolean()
  stockTracked!: boolean;
}
