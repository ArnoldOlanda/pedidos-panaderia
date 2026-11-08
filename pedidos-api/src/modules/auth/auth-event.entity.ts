import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * One row per authentication event.
 *
 * The table has no foreign key to `users` on purpose: an event must outlive
 * the account it talks about. A deleted employee is exactly the case where
 * the trail matters the most, and a foreign key would either block the
 * deletion or cascade the evidence away.
 */
@Entity('auth_audit_log')
export class AuthEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // Null when the event could not be attributed to an account: a login
  // attempt against an email that does not exist, for instance.
  @Column({ type: 'uuid', nullable: true })
  userId!: string | null;

  @Column({ type: 'varchar', length: 254, nullable: true })
  email!: string | null;

  /** The name of the event: `login.success`, `logout`, `session.revoked`... */
  @Column({ type: 'varchar', length: 48 })
  event!: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ip!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  userAgent!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  /**
   * Extra context of the event: the id of the session, the role of the
   * invitation. It never carries a password, a hash or a token.
   */
  @Column({ type: 'jsonb', nullable: true })
  metadata!: Record<string, unknown> | null;
}
