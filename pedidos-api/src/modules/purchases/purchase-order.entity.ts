import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../users/user.entity';
import { Supplier } from './supplier.entity';

/**
 * The header of a purchase.
 *
 * A visit to the supplier is one document: the day it happened, who it was
 * bought from, the notes and the lines of ingredients that are bought in it.
 *
 * The supplier is optional (some shops buy at the corner) and its name is a
 * **snapshot**: the catalog can be renamed later and the purchase keeps the
 * name of the shop the day it was bought.
 */
@Entity('purchase_orders')
@Index('IDX_purchase_orders_purchasedAt', ['purchasedAt'])
@Index('IDX_purchase_orders_supplierId', ['supplierId'])
export class PurchaseOrder {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  /** The day of the purchase. */
  @Column({ type: 'timestamptz' })
  purchasedAt!: Date;

  /** The supplier of the catalog, when the purchase was made to one of them. */
  @Column({ type: 'uuid', nullable: true })
  supplierId!: string | null;

  @ManyToOne(() => Supplier, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'supplierId' })
  supplier?: Supplier | null;

  /** The name of the supplier the day of the purchase: the snapshot. */
  @Column({ type: 'varchar', length: 150, nullable: true })
  supplierName!: string | null;

  @Column({ type: 'text', nullable: true })
  notes!: string | null;

  /** Who registered the purchase. */
  @Column({ type: 'uuid' })
  createdById!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'createdById' })
  createdBy!: User;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
