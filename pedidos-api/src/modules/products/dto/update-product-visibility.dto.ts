import { IsEnum } from 'class-validator';

/**
 * Where the product stands in the catalog.
 *
 * `VISIBLE` puts it back in the menu, `HIDDEN` takes it out of it and
 * `SOLD_OUT` leaves it in the menu but out of stock.
 */
export class UpdateProductVisibilityDto {
  @IsEnum(['VISIBLE', 'HIDDEN', 'SOLD_OUT'] as const, {
    message: 'visibility must be VISIBLE, HIDDEN or SOLD_OUT',
  })
  visibility!: 'VISIBLE' | 'HIDDEN' | 'SOLD_OUT';
}
