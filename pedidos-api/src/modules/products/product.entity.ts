import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Recipe } from '../recipes/recipe.entity';
import { User } from '../users/user.entity';

/**
 * Where the product stands in the catalog.
 *
 * It replaces the daily closing: a product is a permanent entry of the
 * catalog, and what changes is whether it is offered.
 */
export type ProductVisibility = 'VISIBLE' | 'HIDDEN' | 'SOLD_OUT';

@Entity('products')
export class Product {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  recipeId!: string;

  @ManyToOne(() => Recipe, { eager: false })
  @JoinColumn({ name: 'recipeId' })
  recipe!: Recipe;

  @Column({ type: 'varchar', length: 200 })
  name!: string;

  /**
   * The sale price of the product.
   *
   * It is not typed by hand: it comes from the recipe (the cost of the
   * ingredients, the IGV, the labour and the utility the owner set). The
   * column keeps the last computed value so the catalog can be listed
   * without joining the recipes, and it is refreshed every time the recipe
   * of the product changes.
   */
  @Column({ type: 'float' })
  price!: number;

  /**
   * Where the product stands in the catalog.
   *
   * `VISIBLE` is the normal state: in the catalog and orderable. `HIDDEN`
   * takes it out of the public catalog (it stays in the panel). `SOLD_OUT`
   * leaves it in the catalog, marked as exhausted, but it cannot be ordered.
   */
  @Column({
    type: 'enum',
    enum: ['VISIBLE', 'HIDDEN', 'SOLD_OUT'],
    default: 'VISIBLE',
  })
  visibility!: ProductVisibility;

  /**
   * Whether the product is sold from its production batches.
   *
   * The control of the stock is per product: a cake is made in batches and
   * expires, but a pack of napkins is not. A product without stock control
   * is ordered the way it always was, on its visibility alone.
   */
  @Column({ type: 'boolean', default: false })
  stockTracked!: boolean;

  @Column({ type: 'uuid' })
  createdById!: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy!: User;

  @CreateDateColumn()
  createdAt!: Date;
}
