import { IsIn, IsOptional, IsUUID, Matches } from 'class-validator';

/** The kind of movement the ledger can show. */
export const MOVEMENT_TYPES = [
  'PURCHASE',
  'CONSUMPTION',
  'WASTE',
  'ADJUSTMENT',
] as const;

export type MovementType = (typeof MOVEMENT_TYPES)[number];

/**
 * The filters of the ledger of movements.
 *
 * Every filter is optional: an empty query is the whole ledger. The dates
 * are days of the calendar of Lima (`YYYY-MM-DD`), the calendar the shop
 * works in.
 */
export class MovementsQueryDto {
  @IsOptional()
  @IsIn(MOVEMENT_TYPES, {
    message: 'El tipo de movimiento no es válido',
  })
  type?: MovementType;

  @IsOptional()
  @IsUUID('4', { message: 'El insumo no es válido' })
  ingredientId?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'La fecha inicial debe tener el formato YYYY-MM-DD',
  })
  from?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'La fecha final debe tener el formato YYYY-MM-DD',
  })
  to?: string;
}
