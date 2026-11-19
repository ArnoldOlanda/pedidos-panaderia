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
 * A purchase to a supplier.
 *
 * The quantities and the price are stored in the **usage unit** of the
 * ingredient (grams, milliliters, units), not in the unit it is bought in
 * (kilos, liters): that is the unit the recipes use, so the stock and the
 * consumption speak the same language.
 */
@Entity('ingredient_purchases')
@Index('IDX_ingredient_purchases_ingredientId', ['ingredientId'])
export class IngredientPurchase {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  ingredientId!: string;

  @ManyToOne(() => Ingredient, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ingredientId' })
  ingredient!: Ingredient;

  /** How much was bought, in usage units. */
  @Column({ type: 'float' })
  quantity!: number;

  /** What each usage unit cost, in money. */
  @Column({ type: 'float' })
  unitPrice!: number;

  /** When it was bought. */
  @Column({ type: 'timestamptz' })
  purchasedAt!: Date;

  /** Who it was bought from. It is optional: some shops buy at the corner. */
  @Column({ type: 'varchar', length: 150, nullable: true })
  supplier!: string | null;

  @Column({ type: 'uuid' })
  createdById!: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy!: User;

  @CreateDateColumn()
  createdAt!: Date;
}
