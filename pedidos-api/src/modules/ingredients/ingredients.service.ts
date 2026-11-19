import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { Ingredient, IngredientUnit } from './ingredient.entity';
import { InventoryService } from '../inventory/inventory.service';
import {
  ALLOWED_UNIT_PAIRS,
  AllowedUnitPair,
  resolveConversionFactor,
} from './ingredient-units';
import { CreateIngredientDto } from './dto/create-ingredient.dto';
import { UpdateIngredientDto } from './dto/update-ingredient.dto';

/**
 * An ingredient with its stock.
 *
 * The `available` is `null` when the stock of the ingredient is not counted:
 * `null` means "not counted", not "none".
 */
export interface IngredientWithStock extends Ingredient {
  available: number | null;
}

const PURCHASE_UNIT_TOO_SMALL =
  'la unidad de compra debe ser mayor o igual que la de uso';
const DUPLICATE_NAME = 'ya existe un insumo con ese nombre';
const IN_USE = 'no se puede eliminar el insumo porque está en uso por una receta';
const EMPTY_NAME = 'el nombre del insumo no puede estar vacío';

@Injectable()
export class IngredientsService {
  constructor(
    @InjectRepository(Ingredient)
    private readonly repo: Repository<Ingredient>,
    private readonly inventory: InventoryService,
  ) {}

  // Postgres SQLSTATE codes surfaced by the unique index and the recipe FK.
  private static readonly PG_UNIQUE_VIOLATION = '23505';
  private static readonly PG_FK_VIOLATION = '23503';

  private driverCode(err: unknown): string | undefined {
    if (!(err instanceof QueryFailedError)) return undefined;
    return (err as unknown as { driverError?: { code?: string } }).driverError
      ?.code;
  }

  private normalizeName(rawName: string): string {
    const name = rawName.trim();
    if (name.length === 0) {
      throw new BadRequestException(EMPTY_NAME);
    }
    return name;
  }

  private assertConversionPair(
    usageUnit: IngredientUnit,
    purchaseUnit: IngredientUnit,
    conversionFactor: number,
  ): void {
    const expected = resolveConversionFactor(usageUnit, purchaseUnit);
    if (expected === null) {
      throw new BadRequestException(PURCHASE_UNIT_TOO_SMALL);
    }
    if (conversionFactor !== expected) {
      throw new BadRequestException(
        `conversionFactor no corresponde al par de unidades: se esperaba ${expected}`,
      );
    }
  }

  async create(dto: CreateIngredientDto): Promise<Ingredient> {
    this.assertConversionPair(
      dto.usageUnit,
      dto.purchaseUnit,
      dto.conversionFactor,
    );
    const ingredient = this.repo.create({
      name: this.normalizeName(dto.name),
      usageUnit: dto.usageUnit,
      purchaseUnit: dto.purchaseUnit,
      conversionFactor: dto.conversionFactor,
      purchasePrice: dto.purchasePrice,
    });
    try {
      return await this.repo.save(ingredient);
    } catch (err) {
      if (this.driverCode(err) === IngredientsService.PG_UNIQUE_VIOLATION) {
        throw new ConflictException(DUPLICATE_NAME);
      }
      throw err;
    }
  }

  async update(id: string, dto: UpdateIngredientDto): Promise<Ingredient> {
    const ingredient = await this.findOne(id);
    // Merge the effective pair so a PATCH changing only one side still
    // validates the resulting usage/purchase combination.
    const usageUnit = dto.usageUnit ?? ingredient.usageUnit;
    const purchaseUnit = dto.purchaseUnit ?? ingredient.purchaseUnit;
    const conversionFactor = dto.conversionFactor ?? ingredient.conversionFactor;
    this.assertConversionPair(usageUnit, purchaseUnit, conversionFactor);
    if (dto.name !== undefined && dto.name !== null) {
      ingredient.name = this.normalizeName(dto.name);
    }
    ingredient.usageUnit = usageUnit;
    ingredient.purchaseUnit = purchaseUnit;
    ingredient.conversionFactor = conversionFactor;
    // The price of the ingredient is the cost of the recipes that use it:
    // when it changes, the cost has to run through the recipes and their
    // products. A correction made by hand runs the same chain as a
    // purchase.
    const priceChanged =
      dto.purchasePrice !== undefined &&
      dto.purchasePrice !== null &&
      dto.purchasePrice !== ingredient.purchasePrice;
    if (dto.purchasePrice !== undefined && dto.purchasePrice !== null) {
      ingredient.purchasePrice = dto.purchasePrice;
    }
    if (dto.stockTracked !== undefined && dto.stockTracked !== null) {
      ingredient.stockTracked = dto.stockTracked;
    }
    try {
      const saved = await this.repo.save(ingredient);
      if (priceChanged) {
        await this.inventory.repriceRecipesUsing(saved.id);
      }
      return saved;
    } catch (err) {
      if (this.driverCode(err) === IngredientsService.PG_UNIQUE_VIOLATION) {
        throw new ConflictException(DUPLICATE_NAME);
      }
      throw err;
    }
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    try {
      const result = await this.repo.delete({ id });
      if (!result.affected) {
        throw new NotFoundException(`ingredient ${id} not found`);
      }
    } catch (err) {
      if (this.driverCode(err) === IngredientsService.PG_FK_VIOLATION) {
        throw new ConflictException(IN_USE);
      }
      throw err;
    }
  }

  async list(): Promise<IngredientWithStock[]> {
    const rows = await this.repo.find({ order: { name: 'ASC' } });
    return this.withStock(rows);
  }

  async findOne(id: string): Promise<IngredientWithStock> {
    const ingredient = await this.repo.findOne({ where: { id } });
    if (!ingredient) {
      throw new NotFoundException(`ingredient ${id} not found`);
    }
    const [withStock] = await this.withStock([ingredient]);
    return withStock;
  }

  /**
   * The ingredients with the stock that is left.
   *
   * The stock is computed by the inventory (what was bought minus what was
   * used); this service only puts it next to the ingredient.
   */
  private async withStock(rows: Ingredient[]): Promise<IngredientWithStock[]> {
    const stock = await this.inventory.stockOf(rows.map((row) => row.id));
    return rows.map((row) => ({
      ...row,
      available: stock.get(row.id) ?? null,
    }));
  }

  listAllowedUnitPairs(): readonly AllowedUnitPair[] {
    return ALLOWED_UNIT_PAIRS;
  }
}
