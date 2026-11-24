import { Type } from 'class-transformer';
import { IsDate, IsInt, IsISO8601, IsOptional, IsUUID, Min } from 'class-validator';

/**
 * The registration of a batch of production.
 *
 * The expiration is optional: when it is not there, it comes from the
 * useful life of the recipe of the product.
 */
export class CreateBatchDto {
  @IsUUID()
  productId!: string;

  /** How many units were made. */
  @IsInt()
  @Min(1)
  quantity!: number;

  /** When the units were made. It is now, when the client does not say. */
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  producedAt?: Date;

  /** When the units expire. It is the useful life of the recipe, when the client does not say. */
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  expiresAt?: Date;
}
