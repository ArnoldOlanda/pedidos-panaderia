import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { UserRole } from '../users/user.entity';

@Entity('push_subscriptions')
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
   * The account is not a relation on purpose: the row only carries the id
   * of the owner of the subscription, and the notice of a new order reads
   * the subscriptions by business, not by account.
   */
  @Column({ type: 'uuid', nullable: true })
  userId!: string | null;

  /**
   * The business of the account that subscribed. It is the boundary of the
   * notice of a new order: the business of somebody else never receives it.
   */
  @Column({ type: 'uuid', nullable: true })
  businessId!: string | null;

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
