import { Type } from 'class-transformer';
import {
  IsDate,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

/**
 * A purchase to a supplier.
 *
 * The quantity and the price are in the **purchase unit** of the ingredient
 * ("3 KG at S/ 6.50 the KG"): that is how the business thinks. The backend
 * converts them to the usage unit, which is the unit the stock and the
 * recipes speak.
 */
export class CreatePurchaseDto {
  /** How much was bought, in the purchase unit of the ingredient. */
  @IsNumber()
  @Min(0.001, { message: 'la cantidad debe ser mayor que cero' })
  quantity!: number;

  /** What one purchase unit cost. */
  @IsNumber()
  @Min(0, { message: 'el precio no puede ser negativo' })
  unitPrice!: number;

  /** When it was bought. It is now, when the client does not say. */
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  purchasedAt?: Date;

  /** Who it was bought from. It is optional: some shops buy at the corner. */
  @IsOptional()
  @IsString()
  @MaxLength(150)
  supplier?: string;
}
