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

@Entity('orders')
export class Order {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  productId!: string;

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

  @Column({
    type: 'enum',
    enum: ['PENDIENTE', 'LISTO', 'ENTREGADO'],
    default: 'PENDIENTE',
  })
  status!: 'PENDIENTE' | 'LISTO' | 'ENTREGADO';

  @CreateDateColumn()
  createdAt!: Date;
}
