import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDate,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { PurchaseLineDto } from './purchase-line.dto';

/**
 * A purchase: a header with N lines of ingredients.
 *
 * The supplier is optional (some shops buy at the corner) and can be given
 * two ways: the one of the catalog (`supplierId`) or a name typed by hand
 * (`supplierName`). When the catalog has a supplier with that name, the
 * purchase is linked to it.
 */
export class CreatePurchaseOrderDto {
  /** The day of the purchase. It is now, when the client does not say. */
  @IsOptional()
  @Type(() => Date)
  @IsDate({ message: 'La fecha de la compra no es válida' })
  purchasedAt?: Date;

  /** The supplier of the catalog. */
  @IsOptional()
  @IsUUID('4', { message: 'El proveedor no es válido' })
  supplierId?: string;

  /** The name of the supplier, when it is not one of the catalog. */
  @IsOptional()
  @IsString({ message: 'El proveedor debe ser un texto' })
  @MaxLength(150, { message: 'El nombre del proveedor es demasiado largo' })
  supplierName?: string;

  /** What to say about the purchase, in words. */
  @IsOptional()
  @IsString({ message: 'Las notas deben ser un texto' })
  @MaxLength(1000, { message: 'Las notas son demasiado largas' })
  notes?: string;

  /**
   * The lines of the purchase: what was bought.
   *
   * The nested DTO needs `@Type` and `@ValidateNested`: with
   * `whitelist: true` the pipe drops the fields it does not know, and
   * without them the lines arrive empty without a word.
   */
  @IsArray({ message: 'La compra debe tener una lista de líneas' })
  @ArrayMinSize(1, { message: 'La compra necesita al menos una línea' })
  @ValidateNested({ each: true })
  @Type(() => PurchaseLineDto)
  lines!: PurchaseLineDto[];
}
