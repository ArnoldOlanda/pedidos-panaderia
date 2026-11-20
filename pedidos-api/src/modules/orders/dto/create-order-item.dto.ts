import { IsInt, IsPositive, IsUUID, Max } from 'class-validator';

/**
 * One product of the cart.
 *
 * The price is **not** here: the client never says what a product costs.
 * The backend reads the product and keeps the snapshot of the price of the
 * day, the same way it did when the order carried a single product.
 */
export class CreateOrderItemDto {
  @IsUUID()
  productId!: string;

  @IsInt()
  @IsPositive()
  @Max(10, { message: 'El máximo es de 10 unidades por pedido' })
  quantity!: number;
}
