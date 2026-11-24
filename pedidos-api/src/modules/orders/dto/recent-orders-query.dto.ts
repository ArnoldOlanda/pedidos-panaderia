import { IsISO8601, IsOptional } from 'class-validator';

/**
 * The query of the recent orders of the business.
 *
 * `since` is the moment from which the orders are counted: the panel asks
 * for the orders that appeared after the last time it looked, so it can
 * warn about the ones that are new. It is optional: without it the answer
 * is the newest orders of the business, whatever they are.
 */
export class RecentOrdersQueryDto {
  @IsOptional()
  @IsISO8601(
    { strict: true },
    { message: 'La fecha debe ser una fecha ISO 8601' },
  )
  since?: string;
}
