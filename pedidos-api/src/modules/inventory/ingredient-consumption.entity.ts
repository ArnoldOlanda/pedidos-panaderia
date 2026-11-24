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
import { ProductionBatch } from '../production/production-batch.entity';

/**
 * What a production batch took from the stock.
 *
 * The consumption is what makes the stock real: without the record, the
 * stock would be a number nobody can take back. It hangs from the batch, so
 * deleting a batch that was loaded wrong gives the ingredients back.
 */
@Entity('ingredient_consumptions')
@Index('IDX_ingredient_consumptions_batchId', ['batchId'])
@Index('IDX_ingredient_consumptions_ingredientId', ['ingredientId'])
export class IngredientConsumption {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  batchId!: string;

  @ManyToOne(() => ProductionBatch, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'batchId' })
  batch!: ProductionBatch;

  @Column({ type: 'uuid' })
  ingredientId!: string;

  @ManyToOne(() => Ingredient, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ingredientId' })
  ingredient!: Ingredient;

  /** How many usage units the batch took. */
  @Column({ type: 'float' })
  quantity!: number;

  /**
   * What one usage unit of this consumption really cost.
   *
   * It is the fifo cost: the weighted average of the purchase lots it took,
   * the oldest first. It is a snapshot: the price of the ingredient moves,
   * but what that batch cost does not.
   */
  @Column({ type: 'float', default: 0 })
  unitCost!: number;

  @CreateDateColumn()
  createdAt!: Date;
}
