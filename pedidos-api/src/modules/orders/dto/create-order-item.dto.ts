import { IsInt, IsPositive, IsUUID } from 'class-validator';

/**
 * One product of the cart.
 *
 * The price is **not** here: the client never says what a product costs.
 * The backend reads the product and keeps the snapshot of the price of the
 * day, the same way it did when the order carried a single product.
 *
 * The messages are in Spanish and they are the ones the buyer reads: the
 * limits of the cart are checked by the service, which can answer with a
 * clean message, and the validation of this DTO only rejects what cannot be
 * a line at all.
 */
export class CreateOrderItemDto {
  @IsUUID(undefined, { message: 'El producto del carrito no es válido' })
  productId!: string;

  @IsInt({ message: 'La cantidad tiene que ser un número entero' })
  @IsPositive({ message: 'La cantidad tiene que ser mayor que cero' })
  quantity!: number;
}
