import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { RecipeIngredientDto } from './create-recipe.dto';

export { RecipeIngredientDto };

export class UpdateRecipeDto {
  @IsString()
  @IsOptional()
  @MinLength(1)
  @MaxLength(200)
  name?: string;

  @IsArray()
  @IsOptional()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => RecipeIngredientDto)
  ingredients?: RecipeIngredientDto[];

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
   * A `null` clears it: the recipe stops having a useful life and its
   * batches have to bring their own expiration.
   */
  @IsInt()
  @IsOptional()
  @Min(1)
  @Max(3650)
  shelfLifeDays?: number | null;
}