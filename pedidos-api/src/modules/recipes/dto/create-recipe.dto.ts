import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class RecipeIngredientDto {
  @IsUUID()
  ingredientId!: string;

  @IsNumber()
  @Min(0.001)
  quantityUsed!: number;
}

export class CreateRecipeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => RecipeIngredientDto)
  ingredients!: RecipeIngredientDto[];

  @IsNumber()
  @IsOptional()
  @Min(0)
  utilidad?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  manoObra?: number;

  /**
   * The useful life of what the recipe makes, in days.
   *
   * It is the default expiration of the production batches made with it.
   */
  @IsInt()
  @IsOptional()
  @Min(1)
  @Max(3650)
  shelfLifeDays?: number | null;
}
