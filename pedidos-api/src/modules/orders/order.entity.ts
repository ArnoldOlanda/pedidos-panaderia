import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Product } from '../products/product.entity';
import { User } from '../users/user.entity';

/**
 * Where the order is delivered.
 *
 * It is an axis of its own: `PICKUP` (recojo en tienda) and `DELIVERY` (a
 * domicilio) are ways of delivering, never ways of paying.
 */
export type OrderDeliveryChannel = 'DELIVERY' | 'PICKUP';

/**
 * How the order is paid.
 *
 * `YAPE` is a way to pay (like cash), never a way of delivering: the
 * business confirms the payment by hand, because there is no public
 * commerce API for Yape.
 */
export type OrderPaymentMethod = 'YAPE' | 'CASH';

/** What the business knows about the payment of the order. */
export type OrderPaymentStatus = 'PENDING' | 'PAID';

@Entity('orders')
export class Order {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  productId!: string;

  /**
   * The business the order belongs to.
   *
   * It is the boundary of the staff's access: the employees see the orders
   * of the business, not only the ones of the products they published
   * themselves.
   */
  @Column({ type: 'uuid' })
  businessId!: string;

  @Column({
    type: 'enum',
    enum: ['DELIVERY', 'PICKUP'],
    default: 'DELIVERY',
  })
  deliveryChannel!: OrderDeliveryChannel;

  @Column({
    type: 'enum',
    enum: ['YAPE', 'CASH'],
    default: 'CASH',
  })
  paymentMethod!: OrderPaymentMethod;

  @Column({
    type: 'enum',
    enum: ['PENDING', 'PAID'],
    default: 'PENDING',
  })
  paymentStatus!: OrderPaymentStatus;

  /**
   * When the payment was confirmed.
   *
   * It is sealed by the backend the moment an employee marks the order as
   * paid; the client never sends the date.
   */
  @Column({ type: 'timestamptz', nullable: true })
  paidAt!: Date | null;

  @ManyToOne(() => Product, { eager: false })
  @JoinColumn({ name: 'productId' })
  product!: Product;

  // The account of the buyer. It is null in the historical orders (the ones
  // placed before the accounts existed) and it is set to null when the buyer
  // deletes the account: the order stays, the business still sees it.
  @Column({ type: 'uuid', nullable: true })
  buyerId!: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'buyerId' })
  buyer!: User | null;

  // The legacy identifiers of the course era. They are not asked anymore and
  // they are not written: the columns stay (the history is intact) and they
  // are nullable.
  @Column({ type: 'varchar', length: 8, nullable: true })
  buyerDni!: string | null;

  @Column({ type: 'varchar', length: 120 })
  buyerName!: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  buyerApellidos!: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  buyerCarrera!: string | null;

  // The snapshot of the contact data of the day of the order: it is what the
  // business sees, even if the buyer changes their address later or deletes
  // their account.
  @Column({ type: 'varchar', length: 255 })
  buyerPhone!: string;

  @Column({ type: 'varchar', length: 255 })
  buyerAddress!: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  buyerNote!: string | null;

  // The device that asked for the order: the push of "your order is ready"
  // still goes there.
  @Column({ type: 'uuid', nullable: true })
  buyerDeviceId!: string | null;

  @Column({ type: 'int' })
  quantity!: number;

  /**
   * The price of one unit, the way the buyer saw it.
   *
   * It is a snapshot: the catalog price moves with the recipe, but the price
   * of an order already placed does not change.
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

  @Column({
    type: 'enum',
    enum: ['PENDIENTE', 'LISTO', 'ENTREGADO'],
    default: 'PENDIENTE',
  })
  status!: 'PENDIENTE' | 'LISTO' | 'ENTREGADO';

  @CreateDateColumn()
  createdAt!: Date;
}
