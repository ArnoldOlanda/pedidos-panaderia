import { IsNumber, IsUUID, Min } from 'class-validator';

/**
 * One line of a purchase: an ingredient and what was paid for it.
 *
 * The quantity and the price are in the **purchase unit** of the ingredient
 * ("3 KG at S/ 6.50 the KG"): that is how the business thinks. The backend
 * converts them to the usage unit, which is the unit the stock and the
 * recipes speak.
 */
export class PurchaseLineDto {
  /** The ingredient that was bought. */
  @IsUUID('4', { message: 'El insumo no es válido' })
  ingredientId!: string;

  /** How much was bought, in the purchase unit of the ingredient. */
  @IsNumber({}, { message: 'la cantidad debe ser un número' })
  @Min(0.001, { message: 'la cantidad debe ser mayor que cero' })
  quantity!: number;

  /** What one purchase unit cost. */
  @IsNumber({}, { message: 'el precio debe ser un número' })
  @Min(0, { message: 'el precio no puede ser negativo' })
  unitPrice!: number;
}
