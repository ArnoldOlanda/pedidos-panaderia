import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * A category of the catalog.
 *
 * The axis the products are grouped by: a product belongs to one category
 * at most, and a category can be empty.
 *
 * The name is unique **without case mattering**: "Panadería" and
 * "panaderia" are the same category. The index of the database is on
 * `lower(name)`, and the service asks for the name the same way.
 *
 * The slug is derived from the name and it is what the public catalog uses
 * in the URL of the filter. It is unique on its own, because two different
 * names can be written the same way once the accents are gone.
 */
@Entity('product_categories')
export class ProductCategory {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 80 })
  name!: string;

  /**
   * The name written the way a URL carries it: lowercase, without accents
   * and with dashes instead of spaces.
   */
  @Column({ type: 'varchar', length: 120 })
  slug!: string;

  /**
   * The place of the category in the catalog.
   *
   * It is explicit instead of being the alphabetical order: the order of
   * the sections of the public catalog is a decision of the business, not
   * an accident of the names.
   */
  @Column({ type: 'int', default: 0 })
  position!: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
