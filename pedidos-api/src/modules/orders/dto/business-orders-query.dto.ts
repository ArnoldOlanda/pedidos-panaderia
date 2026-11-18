import { IsEnum, IsOptional, Matches } from 'class-validator';

/**
 * The filters of the board of the business.
 *
 * Every filter is optional: an empty query is the whole board. The dates are
 * days of the calendar of Lima (`YYYY-MM-DD`), which is the calendar the
 * shop works in.
 */
export class BusinessOrdersQueryDto {
  @IsOptional()
  @IsEnum(['PENDIENTE', 'LISTO', 'ENTREGADO'] as const, {
    message: 'El estado debe ser PENDIENTE, LISTO o ENTREGADO',
  })
  status?: 'PENDIENTE' | 'LISTO' | 'ENTREGADO';

  @IsOptional()
  @IsEnum(['PENDING', 'PAID'] as const, {
    message: 'El estado del pago debe ser PENDING o PAID',
  })
  paymentStatus?: 'PENDING' | 'PAID';

  @IsOptional()
  @IsEnum(['DELIVERY', 'PICKUP'] as const, {
    message: 'El canal de entrega debe ser DELIVERY o PICKUP',
  })
  deliveryChannel?: 'DELIVERY' | 'PICKUP';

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
