import {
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

  @IsString({ message: 'La dirección es obligatoria' })
  @MinLength(1, { message: 'La dirección es obligatoria' })
  @MaxLength(255, { message: 'La dirección es demasiado larga' })
  address!: string;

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
}
