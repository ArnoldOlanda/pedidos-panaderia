import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/**
 * The tenant of the small business. Every user belongs to exactly one, and
 * the column is on the schema from day one: a future multi-business
 * deployment is then a data migration, not a remodel of every table.
 *
 * There is a single default business today (slug `default`, created by the
 * migration and by the seed), but nothing in the code assumes there is only
 * one.
 */
@Entity('businesses')
export class Business {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 120 })
  name!: string;

  @Column({ type: 'varchar', length: 80, unique: true })
  slug!: string;

  @CreateDateColumn()
  createdAt!: Date;
}
