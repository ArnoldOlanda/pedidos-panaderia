import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Ingredient } from '../ingredients/ingredient.entity';
import { User } from '../users/user.entity';
import { InventoryCount } from './inventory-count.entity';

/**
 * The difference between what the system said and what the owner counted.
 *
 * A count is a physical count: the owner counts the store and the system
 * compares. When they do not match, the difference is written here and the
 * stock is corrected. The count that found it is kept: the adjustment points
 * at the count it belongs to.
 */
@Entity('ingredient_adjustments')
@Index('IDX_ingredient_adjustments_ingredientId', ['ingredientId'])
export class IngredientAdjustment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  ingredientId!: string;

  @ManyToOne(() => Ingredient, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ingredientId' })
  ingredient!: Ingredient;

  /** The count that found the difference, when it came from a count. */
  @Column({ type: 'uuid', nullable: true })
  countId!: string | null;

  @ManyToOne(() => InventoryCount, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'countId' })
  count?: InventoryCount | null;

  /** What the owner counted. */
  @Column({ type: 'float' })
  countedQuantity!: number;

  /** What the system believed. */
  @Column({ type: 'float' })
  systemQuantity!: number;

  /** Counted minus system, with its sign. */
  @Column({ type: 'float' })
  difference!: number;

  /** What one usage unit of the difference cost. */
  @Column({ type: 'float' })
  unitCost!: number;

  /** The money of the difference. */
  @Column({ type: 'float' })
  totalCost!: number;

  /** Why the stock moved: "Conteo físico" today. */
  @Column({ type: 'varchar', length: 60 })
  reason!: string;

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
