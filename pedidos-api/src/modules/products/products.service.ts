import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Product, type ProductVisibility } from './product.entity';
import { Recipe } from '../recipes/recipe.entity';
import { StockService, type StockAvailability } from '../production/stock.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductVisibilityDto } from './dto/update-product-visibility.dto';
import { UpdateProductListingDto } from './dto/update-product-listing.dto';
import { UpdateProductStockDto } from './dto/update-product-stock.dto';

/**
 * What the buyer sees in the public catalog.
 *
 * The cost, the profit and the margin are **not** here: they belong to the
 * panel of the business, not to the public catalog.
 */
export interface CatalogProduct {
  id: string;
  name: string;
  price: number;
  /** Whether the product is exhausted: it is visible but not orderable. */
  soldOut: boolean;
  /**
   * The photograph of the product, or `null` when it has none: the public
   * view shows the brand mark in its place.
   */
  imageUrl: string | null;
  /** What the product is, in words. */
  description: string | null;
  /**
   * The units that can still be sold.
   *
   * It is `null` when the product has **no** stock control: `null` means
   * "not controlled", not "none".
   */
  available: number | null;
  /** When what is available expires, the soonest first. */
  nextExpiry: Date | null;
  createdAt: Date;
}

/**
 * What the staff sees in the panel of the catalog.
 *
 * It adds the numbers of the recipe (cost, profit and margin) and the
 * visibility, which the panel is where they are handled from.
 */
export interface PanelProduct {
  id: string;
  name: string;
  recipeId: string;
  recipeName: string;
  /** The production cost of the recipe. */
  cost: number;
  /** The sale price. */
  price: number;
  /** The profit: the sale price minus the production cost. */
  profit: number;
  /** The margin of the recipe, in percent. */
  margin: number;
  visibility: ProductVisibility;
  soldOut: boolean;
  /** The photograph of the product, or `null` when it has none. */
  imageUrl: string | null;
  /** What the product is, in words. */
  description: string | null;
  /**
   * Whether the product is sold from its production batches.
   */
  stockTracked: boolean;
  /** The units that can still be sold, or `null` without stock control. */
  available: number | null;
  /** When what is available expires, the soonest first. */
  nextExpiry: Date | null;
  createdById: string;
  createdByName: string;
  createdAt: Date;
}

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product) private readonly repo: Repository<Product>,
    @InjectRepository(Recipe)
    private readonly recipeRepo: Repository<Recipe>,
    private readonly stock: StockService,
  ) {}

  /**
   * The public catalog: the permanent entries of the menu.
   *
   * The hidden ones are out (the business took them off the menu) and the
   * exhausted ones are in, marked as such: the buyer sees that the cake is
   * sold out without having to ask.
   */
  async listCatalog(): Promise<CatalogProduct[]> {
    const rows = await this.repo.find({
      where: { visibility: In(['VISIBLE', 'SOLD_OUT']) },
      order: { name: 'ASC' },
    });
    const availability = await this.stock.availabilityFor(rows.map((r) => r.id));
    return rows.map((p) => this.toCatalogProduct(p, availability.get(p.id)));
  }

  /**
   * A product of the public catalog.
   *
   * A hidden product is a 404: from the outside it does not exist.
   */
  async findOnePublic(id: string): Promise<CatalogProduct> {
    const p = await this.repo.findOne({ where: { id } });
    if (!p || p.visibility === 'HIDDEN') {
      throw new NotFoundException(`product ${id} not found`);
    }
    const availability = await this.stock.availabilityFor([p.id]);
    return this.toCatalogProduct(p, availability.get(p.id));
  }

  /**
   * The product of the public catalog.
   *
   * The exhausted ones are the ones the business took out of the menu and
   * the ones that ran out of stock: both come as `soldOut`, and neither
   * can be ordered.
   */
  private toCatalogProduct(
    p: Product,
    stock?: StockAvailability,
  ): CatalogProduct {
    const available = p.stockTracked ? (stock?.available ?? 0) : null;
    return {
      id: p.id,
      name: p.name,
      price: p.price,
      soldOut: p.visibility === 'SOLD_OUT' || (available === 0 && p.stockTracked),
      imageUrl: p.imageUrl ?? null,
      description: p.description ?? null,
      available,
      nextExpiry: p.stockTracked ? (stock?.nextExpiry ?? null) : null,
      createdAt: p.createdAt,
    };
  }

  /**
   * The catalog of the business, for the panel.
   *
   * Every product of the business is listed, hidden ones included: the
   * panel is where they are brought back.
   */
  async listPanel(): Promise<PanelProduct[]> {
    const rows = await this.repo.find({
      relations: { recipe: true, createdBy: true },
      order: { name: 'ASC' },
    });
    const availability = await this.stock.availabilityFor(rows.map((r) => r.id));
    return rows.map((p) => this.toPanelProduct(p, availability.get(p.id)));
  }

  /**
   * The numbers of a product, taken from its recipe.
   *
   * The price is the one the product carries, which is the price the buyer
   * is charged: it comes from the recipe and it is refreshed every time the
   * recipe changes. The profit is what is left after the production cost.
   */
  private async toPanelProductOf(p: Product): Promise<PanelProduct> {
    const availability = await this.stock.availabilityFor([p.id]);
    return this.toPanelProduct(p, availability.get(p.id));
  }

  private toPanelProduct(
    p: Product,
    stock?: StockAvailability,
  ): PanelProduct {
    const recipe = p.recipe;
    const cost = recipe?.totalCost ?? 0;
    const price = p.price;
    const available = p.stockTracked ? (stock?.available ?? 0) : null;
    return {
      id: p.id,
      name: p.name,
      recipeId: p.recipeId,
      recipeName: recipe?.name ?? '',
      cost,
      price,
      profit: price - cost,
      margin: recipe?.utilidad ?? 0,
      visibility: p.visibility,
      soldOut:
        p.visibility === 'SOLD_OUT' || (available === 0 && p.stockTracked),
      imageUrl: p.imageUrl ?? null,
      description: p.description ?? null,
      stockTracked: p.stockTracked,
      available,
      nextExpiry: p.stockTracked ? (stock?.nextExpiry ?? null) : null,
      createdById: p.createdById,
      createdByName: p.createdBy?.name ?? '',
      createdAt: p.createdAt,
    };
  }

  /**
   * Publishes a product.
   *
   * The price is not asked: it comes from the recipe, which already knows
   * the cost of the ingredients, the labour and the utility.
   */
  async create(dto: CreateProductDto, createdById: string): Promise<PanelProduct> {
    const recipe = await this.recipeRepo.findOne({
      where: { id: dto.recipeId },
    });
    if (!recipe) {
      throw new NotFoundException(`recipe ${dto.recipeId} not found`);
    }
    const product = this.repo.create({
      recipeId: dto.recipeId,
      name: dto.name,
      price: recipe.suggestedPrice,
      visibility: 'VISIBLE',
      imageUrl: dto.imageUrl ?? null,
      description: dto.description ?? null,
      createdById,
    });
    const saved = await this.repo.save(product);
    // The panel shape needs the recipe and the author: they are loaded with
    // the product that was just saved, so the answer is the same one the
    // panel shows.
    return this.toPanelProductOf(
      await this.repo.findOne({
        where: { id: saved.id },
        relations: { recipe: true, createdBy: true },
      }) ?? saved,
    );
  }
  /**
   * Changes the listing of a product: its name, its photograph and its
   * description.
   *
   * The name of the catalog and the name of the recipe are two different
   * things: the recipe is the recipe, the product is what the buyer is
   * offered ("Torta de chocolate 1kg" out of "Torta de chocolate").
   *
   * A request that carries none of the three fields has nothing to change:
   * it is refused instead of answering "everything is fine" without having
   * touched anything.
   */
  async updateListing(
    id: string,
    dto: UpdateProductListingDto,
  ): Promise<PanelProduct> {
    const product = await this.findWithRelations(id);
    if (
      dto.name === undefined &&
      dto.imageUrl === undefined &&
      dto.description === undefined
    ) {
      throw new BadRequestException(
        'No hay cambios: envía el nombre, la foto o la descripción',
      );
    }
    if (dto.name !== undefined) product.name = dto.name;
    if (dto.imageUrl !== undefined) product.imageUrl = dto.imageUrl;
    if (dto.description !== undefined) product.description = dto.description;
    await this.repo.save(product);
    return this.toPanelProductOf(product);
  }

  /**
   * Changes where the product stands in the catalog.
   *
   * The visibility is the backend's business: the client asks for a state
   * and the server moves the product there, without letting the request
   * carry the price or the author on the way.
   */
  async setVisibility(
    id: string,
    dto: UpdateProductVisibilityDto,
  ): Promise<PanelProduct> {
    const product = await this.findWithRelations(id);
    product.visibility = dto.visibility;
    await this.repo.save(product);
    return this.toPanelProductOf(product);
  }

  /**
   * Turns the stock control of the product on or off.
   *
   * With the control on, the product is sold with the units of its
   * production batches; with it off, it is ordered the way it always was,
   * on its visibility alone.
   */
  async setStockTracked(
    id: string,
    dto: UpdateProductStockDto,
  ): Promise<PanelProduct> {
    const product = await this.findWithRelations(id);
    product.stockTracked = dto.stockTracked;
    await this.repo.save(product);
    const availability = await this.stock.availabilityFor([product.id]);
    return this.toPanelProduct(product, availability.get(product.id));
  }

  private async findWithRelations(id: string): Promise<Product> {
    const product = await this.repo.findOne({
      where: { id },
      relations: { recipe: true, createdBy: true },
    });
    if (!product) {
      throw new NotFoundException(`product ${id} not found`);
    }
    return product;
  }

  /**
   * Refreshes the price of the products made with a recipe.
   *
   * The price of the catalog follows the recipe: when the cost of the
   * ingredients or the utility change, the products made with that recipe
   * are repriced. The orders already placed keep their own snapshot.
   */
  async repriceByRecipe(recipeId: string, suggestedPrice: number): Promise<void> {
    const products = await this.repo.find({ where: { recipeId } });
    for (const product of products) {
      if (product.price === suggestedPrice) continue;
      product.price = suggestedPrice;
      await this.repo.save(product);
    }
  }

  /**
   * Whether the product can be ordered right now.
   *
   * A hidden product is not in the menu and an exhausted one is sold out:
   * neither of them can be ordered.
   */
  async assertOrderable(id: string): Promise<Product> {
    const product = await this.repo.findOne({
      where: { id },
      relations: { recipe: true, createdBy: true },
    });
    if (!product || product.visibility === 'HIDDEN') {
      throw new NotFoundException('El producto no existe');
    }
    if (product.visibility === 'SOLD_OUT') {
      throw new BadRequestException('Este producto está agotado');
    }
    return product;
  }
}
