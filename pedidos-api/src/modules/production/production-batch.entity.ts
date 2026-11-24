import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Product } from '../products/product.entity';
import { User } from '../users/user.entity';

/**
 * Where a batch stands.
 *
 * `DISPONIBLE` is the normal state: it has units and it is still good.
 * `AGOTADO` means every unit was reserved or delivered. `VENCIDO` means it
 * expired: those units are not sold anymore, whatever the numbers say.
 */
export type ProductionBatchState = 'DISPONIBLE' | 'AGOTADO' | 'VENCIDO';

/**
 * One elaboration of a product.
 *
 * A bakery sells what it made, and what it made has a date: a cake made on
 * Monday is not a cake made on Friday. The batch is that piece of
 * production: how many units, when they were made and when they expire.
 */
@Entity('production_batches')
@Index('IDX_production_batches_productId', ['productId'])
@Index('IDX_production_batches_expiresAt', ['expiresAt'])
export class ProductionBatch {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  /**
   * The business the batch belongs to.
   *
   * It is copied from the product: the batch is of the bakery, not of the
   * employee that registered it.
   */
  @Column({ type: 'uuid' })
  businessId!: string;

  @Column({ type: 'uuid' })
  productId!: string;

  @ManyToOne(() => Product, { eager: false })
  @JoinColumn({ name: 'productId' })
  product!: Product;

  /** How many units were made. */
  @Column({ type: 'int' })
  quantity!: number;

  /** When the units were made. */
  @Column({ type: 'timestamptz' })
  producedAt!: Date;

  /** When the units expire: past this moment they are not sold anymore. */
  @Column({ type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ type: 'uuid' })
  createdById!: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy!: User;

  @CreateDateColumn()
  createdAt!: Date;
}
