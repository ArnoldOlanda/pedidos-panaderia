import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum IngredientUnit {
  G = 'G',
  KG = 'KG',
  ML = 'ML',
  L = 'L',
  UNIT = 'UNIT',
}

@Entity('ingredients')
@Index('UQ_ingredients_name', ['name'], { unique: true })
export class Ingredient {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 150 })
  name!: string;

  @Column({
    type: 'enum',
    enum: IngredientUnit,
    enumName: 'ingredient_unit_enum',
  })
  usageUnit!: IngredientUnit;

  @Column({
    type: 'enum',
    enum: IngredientUnit,
    enumName: 'ingredient_unit_enum',
  })
  purchaseUnit!: IngredientUnit;

  @Column({ type: 'float' })
  conversionFactor!: number;

  @Column({ type: 'float' })
  purchasePrice!: number;

  /**
   * Whether the stock of the ingredient is counted.
   *
   * Not every ingredient is weighed: a pinch of salt is not. With the count
   * on, the stock is what was bought minus what was used, and producing
   * takes from it. With it off, the price still counts (it is the cost of
   * the recipe) but the stock is not.
   */
  @Column({ type: 'boolean', default: false })
  stockTracked!: boolean;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
