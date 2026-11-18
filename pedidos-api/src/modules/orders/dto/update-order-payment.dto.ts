import { IsEnum } from 'class-validator';

/**
 * The payment state of an order, as the business sets it.
 *
 * There is no automatic confirmation: the person who saw the money arrive
 * is the one who marks the order as paid.
 */
export class UpdateOrderPaymentDto {
  @IsEnum(['PENDING', 'PAID'] as const, {
    message: 'El estado del pago debe ser PENDING o PAID',
  })
  paymentStatus!: 'PENDING' | 'PAID';
}
