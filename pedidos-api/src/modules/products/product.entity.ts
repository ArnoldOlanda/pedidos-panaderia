import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ProductCategory } from '../categories/product-category.entity';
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
   * The photograph of the product.
   *
   * It is a **URL**, not an uploaded file: the panel offers the photographs
   * of the starter set and accepts any URL of its own. A product without a
   * photograph is not broken: the public view shows the brand mark in its
   * place.
   */
  @Column({ type: 'varchar', length: 500, nullable: true })
  imageUrl!: string | null;

  /**
   * What the product is, in words.
   *
   * Plain text, not HTML: it is what the public view reads under the
   * photograph of the product.
   */
  @Column({ type: 'text', nullable: true })
  description!: string | null;

  /**
   * The group the product belongs to.
   *
   * It is nullable on purpose: a product without a category is a normal
   * product, it is simply not grouped. The category is what the public
   * catalog filters by and what it groups the sections by.
   */
  @Index('IDX_products_categoryId')
  @Column({ type: 'uuid', nullable: true })
  categoryId!: string | null;

  @ManyToOne(() => ProductCategory, {
    eager: false,
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'categoryId' })
  category!: ProductCategory | null;

  @Column({ type: 'uuid' })
  createdById!: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy!: User;

  @CreateDateColumn()
  createdAt!: Date;
}
