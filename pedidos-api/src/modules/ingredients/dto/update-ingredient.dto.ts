import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { IngredientUnit } from '../ingredient.entity';

export class UpdateIngredientDto {
  @IsString()
  @IsOptional()
  @MinLength(1)
  @MaxLength(150)
  name?: string;

  @IsEnum(IngredientUnit)
  @IsOptional()
  usageUnit?: IngredientUnit;

  @IsEnum(IngredientUnit)
  @IsOptional()
  purchaseUnit?: IngredientUnit;

  @IsNumber()
  @IsOptional()
  @Min(1, { message: 'el factor de conversión debe ser mayor o igual que 1' })
  conversionFactor?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  purchasePrice?: number;

  /**
   * Whether the stock of the ingredient is counted.
   *
   * With the count on, the stock is what was bought minus what was used and
   * producing takes from it; with it off, the price still counts but the
   * stock is not.
   */
  @IsBoolean()
  @IsOptional()
  stockTracked?: boolean;
}
