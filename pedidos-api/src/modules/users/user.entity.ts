import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Business } from '../businesses/business.entity';

export type UserRole = 'OWNER' | 'EMPLOYEE' | 'BUYER';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // Legacy identifier: the course-era users were identified by DNI, and the
  // seed values are published in the README. Kept for the rows that still
  // carry it and nullable because new users are identified by email.
  @Column({ type: 'varchar', length: 8, nullable: true })
  dni!: string | null;

  @Column({ type: 'varchar', length: 120 })
  name!: string;

  @Column({ type: 'varchar', length: 254, nullable: true })
  email!: string | null;

  // The contact of the buyer. They are the defaults of the order form: the
  // order itself carries its own snapshot of what the buyer typed that day
  // (D8), so a change here never rewrites the history.
  @Column({ type: 'varchar', length: 32, nullable: true })
  phone!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  address!: string | null;

  // `select: false` keeps the hash out of every default `find()` result, so
  // an endpoint that hands a User straight to the client (`/auth/me`, the
  // login response) cannot leak it. Reading it requires an explicit
  // `addSelect`.
  @Column({ type: 'varchar', length: 255, nullable: true, select: false })
  passwordHash!: string | null;

  @Column({ type: 'uuid' })
  businessId!: string;

  @ManyToOne(() => Business, { onDelete: 'RESTRICT' })
  business!: Business;

  @Column({
    type: 'enum',
    enum: ['OWNER', 'EMPLOYEE', 'BUYER'],
    default: 'BUYER',
  })
  role!: UserRole;

  // Bumped to invalidate every issued token at once ("close all sessions").
  @Column({ type: 'integer', default: 1 })
  tokenVersion!: number;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  // When the account confirmed its email. It is null while the account is
  // not verified: the account exists and can browse the catalog, but it
  // cannot order until the mail of the verification is answered.
  @Column({ type: 'timestamptz', nullable: true })
  emailVerifiedAt!: Date | null;

  // The TOTP secret of the second factor, **encrypted** with AES-256-GCM.
  // It cannot be hashed the way the password is: verifying a code needs the
  // secret in clear. It is `select: false` for the same reason the password
  // hash is: it never travels in a default query, and it is never part of
  // the answer of an endpoint.
  @Column({ type: 'varchar', length: 512, nullable: true, select: false })
  twoFactorSecret!: string | null;

  // Whether the login has to ask for the code of the authenticator app. A
  // user can have a pending secret (a setup that was never confirmed) and
  // still have this flag off.
  @Column({ type: 'boolean', default: false })
  twoFactorEnabled!: boolean;

  // The last step of the TOTP that was accepted for this user.
  //
  // A code of the authenticator app is valid for thirty seconds, and the
  // window of tolerance covers one step on each side: without remembering
  // the step, the same code could be used twice inside that window. The
  // step is claimed with a conditional update, so the same step is never
  // accepted twice, not even in parallel.
  @Column({ type: 'integer', nullable: true })
  twoFactorLastStep!: number | null;

  @Column({ type: 'timestamp', nullable: true })
  lastLoginAt!: Date | null;

  @Column({ type: 'jsonb', nullable: true })
  pushSub!: object | null;

  @CreateDateColumn()
  createdAt!: Date;
}
