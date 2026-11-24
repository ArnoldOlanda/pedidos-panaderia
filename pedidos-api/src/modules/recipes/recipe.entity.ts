import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../users/user.entity';
import { RecipeIngredient } from './recipe-ingredient.entity';

@Entity('recipes')
@Index('IDX_recipes_name', ['name'])
@Index('IDX_recipes_createdById', ['createdById'])
export class Recipe {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 200 })
  name!: string;

  @OneToMany(() => RecipeIngredient, (line) => line.recipe, {
    cascade: ['insert'],
  })
  ingredients!: RecipeIngredient[];

  @Column({ type: 'float', default: 100 })
  utilidad!: number;

  @Column({ type: 'float', default: 20 })
  manoObra!: number;

  @Column({ type: 'float' })
  totalCost!: number;

  @Column({ type: 'float' })
  suggestedPrice!: number;

  /**
   * The useful life of what this recipe makes, in days.
   *
   * It is the default expiration of the production batches made with it:
   * a batch elaborated today expires that many days later. It is optional
   * because the baker knows the useful life of some things better than any
   * formula, and in that case the expiration is written on the batch.
   */
  @Column({ type: 'int', nullable: true })
  shelfLifeDays!: number | null;

  @Column({ type: 'uuid' })
  createdById!: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy!: User;

  @CreateDateColumn()
  createdAt!: Date;
}
