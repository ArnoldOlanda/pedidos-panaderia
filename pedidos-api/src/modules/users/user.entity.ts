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

  @Column({ type: 'timestamp', nullable: true })
  lastLoginAt!: Date | null;

  @Column({ type: 'jsonb', nullable: true })
  pushSub!: object | null;

  @CreateDateColumn()
  createdAt!: Date;
}
