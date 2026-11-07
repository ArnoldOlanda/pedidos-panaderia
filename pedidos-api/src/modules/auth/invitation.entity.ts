import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Business } from '../businesses/business.entity';
import { User, type UserRole } from '../users/user.entity';

/**
 * An invitation to join the business. The owner creates it, the mailer
 * delivers the link, and the invited person sets their own password through
 * it — there is no public registration path for staff.
 */
@Entity('invitations')
export class Invitation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  businessId!: string;

  @ManyToOne(() => Business, { onDelete: 'CASCADE' })
  business!: Business;

  @Column({ type: 'varchar', length: 254 })
  email!: string;

  @Column({
    type: 'enum',
    enum: ['OWNER', 'EMPLOYEE', 'BUYER'],
    default: 'EMPLOYEE',
  })
  role!: UserRole;

  @Column({ type: 'varchar', length: 128, unique: true })
  tokenHash!: string;

  @Column({ type: 'uuid' })
  invitedById!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  invitedBy!: User;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @Column({ type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  acceptedAt!: Date | null;
}
