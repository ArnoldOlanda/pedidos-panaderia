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

/**
 * A physical count of the store.
 *
 * The owner counts what is in the shelves and the system compares it with
 * what it believed. The count is the header; the differences it found are
 * the adjustments that point at it.
 */
@Entity('inventory_counts')
export class InventoryCount {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  /** The day of the count. */
  @Column({ type: 'timestamptz' })
  countedAt!: Date;

  /** A note of the owner: how the count went. */
  @Column({ type: 'text', nullable: true })
  notes!: string | null;

  @Column({ type: 'uuid' })
  createdById!: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy!: User;

  @CreateDateColumn()
  createdAt!: Date;
}
