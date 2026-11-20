import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Order } from './order.entity';
import { Product } from '../products/product.entity';

/**
 * A line of an order: one product of the purchase.
 *
 * The price and the name are a **snapshot**: the catalog price moves with
 * the recipe, but the price of an order already placed does not change. The
 * same rule the order had when it carried a single product, now per line.
 */
@Entity('order_items')
@Index('IDX_order_items_orderId', ['orderId'])
@Index('IDX_order_items_productId', ['productId'])
export class OrderItem {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  orderId!: string;

  @ManyToOne(() => Order, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'orderId' })
  order!: Order;

  @Column({ type: 'uuid' })
  productId!: string;

  @ManyToOne(() => Product, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'productId' })
  product!: Product;

  /**
   * The place of the line in the cart.
   *
   * The first product the buyer put in the cart is the first line. It is
   * what keeps the lines in the order the buyer chose, and what makes the
   * revert of the migration deterministic: the lines of one order are
   * written in the same transaction and share the same `createdAt`, so the
   * moment alone would let a random uuid decide which line comes back.
   */
  @Column({ type: 'int' })
  position!: number;

  /** How many units of this product the buyer asked for. */
  @Column({ type: 'int' })
  quantity!: number;

  /**
   * The price of one unit, the way the buyer saw it.
   *
   * It is a snapshot: the catalog price moves with the recipe, but the
   * price of an order already placed does not change.
   */
  @Column({ type: 'float' })
  unitPrice!: number;

  /**
   * The name of the product, the way the buyer saw it.
   *
   * It is a snapshot for the same reason as the price: the product can be
   * renamed later and the order keeps the name it was made with.
   */
  @Column({ type: 'varchar', length: 200 })
  productName!: string;

  @CreateDateColumn()
  createdAt!: Date;
}
