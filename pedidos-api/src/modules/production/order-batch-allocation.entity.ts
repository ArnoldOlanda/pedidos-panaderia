import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Order } from '../orders/order.entity';
import { ProductionBatch } from './production-batch.entity';

/**
 * The units of a batch that an order takes.
 *
 * One order can touch several batches (the buyer wants five and there are
 * three in one batch and two in another), so there is one row per batch the
 * order touches. The row is the reservation: those units are not sold
 * anymore, which is what keeps the catalog from promising more than what
 * was made.
 */
@Entity('order_batch_allocations')
@Index('IDX_order_batch_allocations_orderId', ['orderId'])
@Index('IDX_order_batch_allocations_batchId', ['batchId'])
export class OrderBatchAllocation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  orderId!: string;

  @ManyToOne(() => Order, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'orderId' })
  order!: Order;

  @Column({ type: 'uuid' })
  batchId!: string;

  @ManyToOne(() => ProductionBatch, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'batchId' })
  batch!: ProductionBatch;

  /** How many units of the batch this order takes. */
  @Column({ type: 'int' })
  quantity!: number;

  /** Whether the order was already delivered: those units are sold. */
  @Column({ type: 'boolean', default: false })
  delivered!: boolean;

  @CreateDateColumn()
  createdAt!: Date;
}
