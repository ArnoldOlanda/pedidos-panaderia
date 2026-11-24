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
import { PurchaseOrder } from '../purchases/purchase-order.entity';
import { Supplier } from '../purchases/supplier.entity';
import { User } from '../users/user.entity';

/**
 * A line of a purchase.
 *
 * The quantities and the price are stored in the **usage unit** of the
 * ingredient (grams, milliliters, units), not in the unit it is bought in
 * (kilos, liters): that is the unit the recipes use, so the stock and the
 * consumption speak the same language.
 *
 * Every line belongs to a header (the purchase it is part of) and, when the
 * purchase was made to a supplier of the catalog, to that supplier. The
 * text of `supplier` stays: it is the name of the shop the day of the
 * purchase, the snapshot of the catalog.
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

  /**
   * How much of this purchase is still in the store.
   *
   * It is the **lot**: the stock is a pool of lots and the oldest one is the
   * first that leaves (that is the fifo). A purchase that was already used
   * up has zero left, and its units are the ones the cost of a consumption
   * takes.
   */
  @Column({ type: 'float', default: 0 })
  remainingQuantity!: number;

  /** When it was bought. */
  @Column({ type: 'timestamptz' })
  purchasedAt!: Date;

  /** Who it was bought from. It is optional: some shops buy at the corner. */
  @Column({ type: 'varchar', length: 150, nullable: true })
  supplier!: string | null;

  /**
   * The supplier of the catalog this purchase was made to, when it was made
   * to one of them.
   *
   * It is not the same as the text above: the text is the name of the shop
   * the day of the purchase (the snapshot), and this one is the row of the
   * catalog.
   */
  @Column({ type: 'uuid', nullable: true })
  supplierId!: string | null;

  @ManyToOne(() => Supplier, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'supplierId' })
  catalogSupplier?: Supplier | null;

  /** The purchase this line belongs to. */
  @Column({ type: 'uuid' })
  purchaseOrderId!: string;

  @ManyToOne(() => PurchaseOrder, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'purchaseOrderId' })
  purchaseOrder!: PurchaseOrder;

  @Column({ type: 'uuid' })
  createdById!: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy!: User;

  @CreateDateColumn()
  createdAt!: Date;
}
