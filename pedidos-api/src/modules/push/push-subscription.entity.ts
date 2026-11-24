import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Business } from '../businesses/business.entity';
import { User, type UserRole } from '../users/user.entity';

@Entity('push_subscriptions')
@Index('IDX_push_subscriptions_businessId', ['businessId'])
export class PushSubscription {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 64 })
  deviceId!: string;

  @Column({ type: 'text', unique: true })
  endpoint!: string;

  @Column({ type: 'text' })
  p256dh!: string;

  @Column({ type: 'text' })
  auth!: string;

  /**
   * The account that subscribed, when the subscription was made with a
   * session. It is null for a visitor without a session: that subscription
   * belongs to the device and to nobody else.
   *
   * The account is a relation with ON DELETE CASCADE, exactly as the
   * migration created it: when the account goes, the subscription goes
   * with it, and a subscription without an account never belongs to the
   * business.
   */
  @Column({ type: 'uuid', nullable: true })
  userId!: string | null;

  /**
   * The account of the subscription, when there is one.
   */
  @ManyToOne(() => User, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId', foreignKeyConstraintName: 'FK_push_subscriptions_userId' })
  user!: User | null;

  /**
   * The business of the account that subscribed. It is the boundary of the
   * notice of a new order: the business of somebody else never receives it.
   *
   * The relation and the index are the ones of the migration: a future
   * `migration:generate` must not propose to drop them.
   */
  @Column({ type: 'uuid', nullable: true })
  businessId!: string | null;

  /**
   * The business of the subscription, when there is one.
   */
  @ManyToOne(() => Business, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'businessId',
    foreignKeyConstraintName: 'FK_push_subscriptions_businessId',
  })
  business!: Business | null;

  /**
   * The role of the account that subscribed. The buyer shares the business
   * with the owner, so the role is what tells the team from the buyer: only
   * the subscriptions of an owner or an employee hear the notice of the
   * business.
   *
   * It is the same enum of the role of a user, and not a new one.
   */
  @Column({
    type: 'enum',
    enumName: 'users_role_enum',
    enum: ['OWNER', 'EMPLOYEE', 'BUYER'],
    nullable: true,
  })
  role!: UserRole | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
