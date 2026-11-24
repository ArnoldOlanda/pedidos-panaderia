import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../users/user.entity';

/**
 * A pending second factor step: the user passed the email and the password,
 * and still has to confirm the code of the authenticator app.
 *
 * Only the hash of the token is stored, so a leaked database row cannot be
 * turned into a working challenge. `usedAt` is what makes it single-use, and
 * `expiresAt` is what makes it short-lived.
 *
 * The timestamps are `timestamptz` on purpose: the comparisons of the
 * lifetime of the challenge must not depend on the timezone of the server.
 */
@Entity('two_factor_challenges')
export class TwoFactorChallenge {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // The challenges of a user are looked up by this column: the index that
  // the migration creates has to be declared here too, or the next
  // generated migration would drop it.
  @Index('IDX_two_factor_challenges_userId')
  @Column({ type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  user!: User;

  // SHA-256 of the challenge token: a leaked database dump must not hand out
  // usable challenges.
  @Column({ type: 'varchar', length: 128, unique: true })
  tokenHash!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @Column({ type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  usedAt!: Date | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ip!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  userAgent!: string | null;
}
