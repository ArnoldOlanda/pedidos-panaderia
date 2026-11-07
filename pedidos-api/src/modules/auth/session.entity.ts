import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../users/user.entity';

/**
 * A server-side session. The cookie carries a signed token that points at
 * this row; revoking the row kills the session immediately instead of
 * waiting out the token's expiry, which is what makes logout real.
 *
 * Timestamps are `timestamptz` on purpose: the repo's legacy columns use
 * `timestamp without time zone`, and that choice is exactly what makes the
 * `closesAt` comparison depend on the server's TZ (a known follow-up). A
 * new table should not inherit that trap.
 */
@Entity('sessions')
export class Session {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  user!: User;

  // SHA-256 of the session secret: a leaked database dump must not hand out
  // usable session tokens.
  @Column({ type: 'varchar', length: 128, unique: true })
  tokenHash!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @Column({ type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  revokedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastUsedAt!: Date | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ip!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  userAgent!: string | null;
}
