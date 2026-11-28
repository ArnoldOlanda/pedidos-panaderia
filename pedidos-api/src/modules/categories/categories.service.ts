import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { slugifyCategory } from './category-slug';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { ProductCategory } from './product-category.entity';
import { Product } from '../products/product.entity';

const NAME_TAKEN = 'Ya existe una categoría con ese nombre';
const NOT_FOUND = 'La categoría no existe';

/**
 * A category, as the panel and the public catalog see it.
 */
export interface CategoryView {
  id: string;
  name: string;
  /** The name written the way a URL carries it. */
  slug: string;
  /** The place of the category in the catalog. */
  position: number;
  /**
   * How many products of the public catalog are in this category.
   *
   * It counts what the buyer can see: the hidden products of the panel are
   * not counted, so the number never says more than the catalog shows.
   */
  productCount: number;
  createdAt: string;
}

/**
 * The catalog of the categories.
 *
 * A category is a group of products, nothing more: it does not change the
 * price of anything, it does not touch the recipes and it does not have to
 * be used at all. A product without a category is a normal product.
 */
@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(ProductCategory)
    private readonly categories: Repository<ProductCategory>,
    @InjectRepository(Product)
    private readonly products: Repository<Product>,
  ) {}

  /**
   * The categories, in the order of the catalog.
   */
  async list(): Promise<CategoryView[]> {
    const rows = await this.categories.find({
      order: { position: 'ASC', name: 'ASC' },
    });
    const counts = await this.visibleProductCounts();
    return rows.map((row) => this.toView(row, counts.get(row.id) ?? 0));
  }

  /**
   * The category of that slug, or `null` when there is none.
   *
   * It is how the public catalog answers a filter that arrives in the URL.
   */
  async findBySlug(slug: string): Promise<ProductCategory | null> {
    const trimmed = slug.trim();
    if (!trimmed) return null;
    return this.categories.findOne({ where: { slug: trimmed } });
  }

  /**
   * Registers a category.
   *
   * The name is unique without case mattering: "Panadería" and "panaderia"
   * are the same category.
   */
  async create(dto: CreateCategoryDto): Promise<CategoryView> {
    const name = this.normalizeName(dto.name);
    await this.assertNameIsFree(name);
    const category = this.categories.create({
      name,
      slug: await this.uniqueSlug(slugifyCategory(name)),
      position: dto.position ?? (await this.nextPosition()),
    });
    const saved = await this.categories.save(category);
    return this.toView(saved, 0);
  }

  /**
   * Changes a category.
   *
   * What is not sent stays as it is. A new name brings a new slug with it:
   * the slug is derived, never invented.
   */
  async update(id: string, dto: UpdateCategoryDto): Promise<CategoryView> {
    const category = await this.findOne(id);
    if (dto.name !== undefined) {
      const name = this.normalizeName(dto.name);
      await this.assertNameIsFree(name, id);
      category.name = name;
      category.slug = await this.uniqueSlug(slugifyCategory(name), id);
    }
    if (dto.position !== undefined) {
      category.position = dto.position;
    }
    const saved = await this.categories.save(category);
    return this.toView(saved, 0);
  }

  /**
   * Removes a category.
   *
   * The products that were in it are not deleted and are not blocked: they
   * are left without a category, which is a state every product can be in.
   */
  async remove(id: string): Promise<void> {
    await this.findOne(id);
    await this.categories.delete({ id });
  }

  private async findOne(id: string): Promise<ProductCategory> {
    const category = await this.categories.findOne({ where: { id } });
    if (!category) {
      throw new NotFoundException(NOT_FOUND);
    }
    return category;
  }

  /**
   * Refuses a name that is already taken by another category.
   */
  private async assertNameIsFree(name: string, exceptId?: string): Promise<void> {
    const query = this.categories
      .createQueryBuilder('c')
      .where('LOWER(c."name") = LOWER(:name)', { name });
    if (exceptId) {
      query.andWhere('c."id" != :id', { id: exceptId });
    }
    const existing = await query.getOne();
    if (existing && existing.id !== exceptId) {
      throw new ConflictException(NAME_TAKEN);
    }
  }

  /**
   * A slug that no other category is using.
   *
   * Two different names can be written the same way once the accents are
   * gone ("Panadería" and "Panaderia!"): the second one gets a number at
   * the end instead of stealing the link of the first.
   */
  private async uniqueSlug(base: string, exceptId?: string): Promise<string> {
    const root = base || 'categoria';
    let candidate = root;
    let suffix = 2;
    while (true) {
      const existing = await this.categories.findOne({
        where: { slug: candidate },
      });
      if (!existing || existing.id === exceptId) return candidate;
      candidate = `${root}-${suffix}`;
      suffix += 1;
    }
  }

  /**
   * The place of a category that does not say where it goes: after the
   * last one.
   */
  private async nextPosition(): Promise<number> {
    const last = await this.categories.find({
      order: { position: 'DESC' },
      take: 1,
    });
    const position = last[0]?.position ?? -1;
    return position + 1;
  }

  private normalizeName(name: string): string {
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      throw new BadRequestException('El nombre de la categoría es obligatorio');
    }
    return trimmed;
  }

  /**
   * How many products of the public catalog each category has.
   *
   * Only what the buyer can see is counted: the hidden products of the
   * panel are not part of the public catalog.
   */
  private async visibleProductCounts(): Promise<Map<string, number>> {
    const rows = await this.products.find({
      where: { visibility: In(['VISIBLE', 'SOLD_OUT']) },
      select: { categoryId: true },
    });
    const counts = new Map<string, number>();
    for (const row of rows) {
      if (!row.categoryId) continue;
      counts.set(row.categoryId, (counts.get(row.categoryId) ?? 0) + 1);
    }
    return counts;
  }

  private toView(row: ProductCategory, productCount: number): CategoryView {
    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      position: row.position,
      productCount,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
