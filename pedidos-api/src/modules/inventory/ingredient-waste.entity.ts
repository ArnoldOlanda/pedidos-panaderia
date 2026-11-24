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

/**
 * The material that was thrown away.
 *
 * A waste is a consumption that nobody got: the flour that fell, the cream
 * that expired, the cake that was dropped. It leaves the store the same way
 * a consumption does (it takes from the oldest lots), so it has a **real
 * cost**: what that material really cost is part of the loss of the month.
 */
@Entity('ingredient_wastes')
@Index('IDX_ingredient_wastes_ingredientId', ['ingredientId'])
export class IngredientWaste {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  ingredientId!: string;

  @ManyToOne(() => Ingredient, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ingredientId' })
  ingredient!: Ingredient;

  /** How much was thrown away, in usage units. */
  @Column({ type: 'float' })
  quantity!: number;

  /** What one usage unit of it really cost (the fifo cost). */
  @Column({ type: 'float' })
  unitCost!: number;


  /** Why it was thrown away: roto, derrame, vencido, otro. */
  @Column({ type: 'varchar', length: 60 })
  reason!: string;

  /** A note of the owner: what happened, in his words. */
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
