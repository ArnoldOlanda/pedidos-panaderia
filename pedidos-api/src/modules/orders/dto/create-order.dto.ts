import {
  IsEnum,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  MinLength,
} from 'class-validator';

/**
 * The order of a buyer.
 *
 * The name, the phone and the address are the ones the buyer wrote on the
 * day of the order: the order is a record of what was asked for at that
 * moment, not of the profile of the buyer.
 */
export class CreateOrderDto {
  @IsUUID()
  productId!: string;

  @IsInt()
  @IsPositive()
  @Max(10, { message: 'El máximo es de 10 unidades por pedido' })
  quantity!: number;

  @IsString({ message: 'El nombre es obligatorio' })
  @MinLength(1, { message: 'El nombre es obligatorio' })
  @MaxLength(120, { message: 'El nombre es demasiado largo' })
  name!: string;

  @IsString({ message: 'El teléfono es obligatorio' })
  @MinLength(1, { message: 'El teléfono es obligatorio' })
  @MaxLength(255, { message: 'El teléfono es demasiado largo' })
  phone!: string;

  /**
   * The address of the delivery.
   *
   * It is optional at the door because it depends on the channel: a pickup
   * in the store has no address. The rule that ties both is enforced by the
   * service, which knows the channel of the order.
   */
  @IsOptional()
  @IsString({ message: 'La dirección no es válida' })
  @MaxLength(255, { message: 'La dirección es demasiado larga' })
  address?: string;

  @IsOptional()
  @IsString({ message: 'La nota no es válida' })
  @MaxLength(500, { message: 'La nota es demasiado larga' })
  note?: string;

  /**
   * The device of the browser that asked for the order.
   *
   * It is optional: the push of "your order is ready" needs it, but an order
   * without a device is still an order.
   */
  @IsOptional()
  @IsUUID()
  buyerDeviceId?: string;

  /**
   * Where the order is delivered: `DELIVERY` (a domicilio) or `PICKUP`
   * (recojo en tienda). It is the buyer's choice, and the default is the
   * delivery, which is what the app did before the channel existed.
   */
  @IsOptional()
  @IsEnum(['DELIVERY', 'PICKUP'] as const, {
    message: 'El canal de entrega debe ser DELIVERY o PICKUP',
  })
  deliveryChannel?: 'DELIVERY' | 'PICKUP';

  /**
   * How the order is paid: `YAPE` or `CASH`. It is a different axis from the
   * channel: Yape is a way to pay, not a way of delivering.
   */
  @IsOptional()
  @IsEnum(['YAPE', 'CASH'] as const, {
    message: 'El medio de pago debe ser YAPE o CASH',
  })
  paymentMethod?: 'YAPE' | 'CASH';
}
