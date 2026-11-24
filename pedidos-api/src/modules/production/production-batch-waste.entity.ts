import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ProductionBatch } from './production-batch.entity';
import { User } from '../users/user.entity';

/**
 * The production that was written off.
 *
 * A batch of cakes expires or falls and its units are not sellable anymore.
 * Writing them off does not give the ingredients back (they were already
 * baked), but it does put a number on the loss: the real cost of those
 * units, the fifo cost of the ingredients they took.
 */
@Entity('production_batch_wastes')
@Index('IDX_production_batch_wastes_batchId', ['batchId'])
export class ProductionBatchWaste {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  batchId!: string;

  @ManyToOne(() => ProductionBatch, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'batchId' })
  batch!: ProductionBatch;

  /** How many units were written off. */
  @Column({ type: 'int' })
  quantity!: number;

  /** Why they were thrown away: vencido, roto, otro. */
  @Column({ type: 'varchar', length: 60 })
  reason!: string;

  @Column({ type: 'text', nullable: true })
  notes!: string | null;

  /** What those units really cost (the fifo cost of their ingredients). */
  @Column({ type: 'float' })
  realCost!: number;

  @Column({ type: 'uuid' })
  createdById!: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy!: User;

  @CreateDateColumn()
  createdAt!: Date;
}
