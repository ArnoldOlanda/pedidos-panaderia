import { IsOptional, IsUUID, Matches } from 'class-validator';

/**
 * The filters of the board of the purchases.
 *
 * Every filter is optional: an empty query is the whole board. The dates
 * are days of the calendar of Lima (`YYYY-MM-DD`), which is the calendar the
 * shop works in.
 */
export class PurchasesQueryDto {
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

  @IsOptional()
  @IsUUID('4', { message: 'El proveedor no es válido' })
  supplierId?: string;
}
