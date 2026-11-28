import {
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import type { ProductVisibility } from './product.entity';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The service
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'PRODUCTS_REPO',
}));

const PRODUCT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_PRODUCT_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const RECIPE_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const VENDOR_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const CATEGORY_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

const recipe = (overrides: Record<string, unknown> = {}) => ({
  id: RECIPE_ID,
  name: 'Torta de chocolate 1kg',
  totalCost: 17.5,
  suggestedPrice: 35,
  utilidad: 100,
  ...overrides,
});

const productRow = (
  overrides: Partial<{
    id: string;
    name: string;
    price: number;
    visibility: ProductVisibility;
    recipeId: string;
    imageUrl: string | null;
    description: string | null;
    createdById: string;
    createdBy: { id: string; name: string };
    recipe: ReturnType<typeof recipe>;
    categoryId: string | null;
    category: { id: string; name: string; slug: string } | null;
    createdAt: Date;
  }> = {},
) => ({
  id: PRODUCT_ID,
  name: 'Torta de chocolate',
  price: 35,
  visibility: 'VISIBLE' as ProductVisibility,
  recipeId: RECIPE_ID,
  imageUrl: null,
  description: null,
  createdById: VENDOR_ID,
  createdBy: { id: VENDOR_ID, name: 'Empleado E2E' },
  recipe: recipe(),
  categoryId: null,
  category: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  ...overrides,
});

/**
 * The rows of the table, with the filter of the query applied the way the
 * database would apply it: the hidden products are out of the public
 * catalog because the query asks for the visible and the exhausted ones.
 */
const findWithFilter = (rows: ReturnType<typeof productRow>[]) =>
  jest.fn(async (options: any) => {
    const visibility = options?.where?.visibility;
    if (visibility && typeof visibility === 'object' && 'value' in visibility) {
      const allowed = visibility.value as string[];
      return rows.filter((row) => allowed.includes(row.visibility));
    }
    return rows;
  });

describe('ProductsService', () => {
  let svc: ProductsService;
  const repo = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
  };
  const recipeRepo = {
    findOne: jest.fn(),
  };
  // The categories of the catalog: the product points at one of them, or at
  // none.
  const categoryRepo = {
    findOne: jest.fn(),
  };
  // The stock of the production: the catalog asks it what is available and
  // when it expires.
  const stock = {
    availabilityFor: jest.fn(async () => new Map()),
  };

  beforeEach(() => {
    repo.create.mockReset();
    repo.save.mockReset();
    repo.find.mockReset();
    repo.findOne.mockReset();
    recipeRepo.findOne.mockReset();
    categoryRepo.findOne.mockReset();
    categoryRepo.findOne.mockImplementation(async () => ({
      id: CATEGORY_ID,
      name: 'Tortas',
      slug: 'tortas',
      position: 0,
    }));
    repo.create.mockImplementation((input: any) => ({
      ...input,
      id: PRODUCT_ID,
      createdAt: new Date('2026-01-01T00:00:00Z'),
    }));
    repo.save.mockImplementation(async (row: any) => row);
    stock.availabilityFor.mockImplementation(async () => new Map());
    svc = new ProductsService(
      repo as any,
      recipeRepo as any,
      categoryRepo as any,
      stock as any,
    );
  });

  describe('listCatalog', () => {
    it('lists the visible and the exhausted products, and leaves the hidden ones out', async () => {
      const rows = [
        productRow({ id: PRODUCT_ID, visibility: 'VISIBLE' }),
        productRow({ id: OTHER_PRODUCT_ID, visibility: 'SOLD_OUT' }),
        productRow({ id: 'hidden-1', visibility: 'HIDDEN' }),
      ];
      repo.find.mockImplementation(findWithFilter(rows));
      stock.availabilityFor.mockImplementation(async () =>
        new Map([
          [PRODUCT_ID, { available: 6, nextExpiry: null }],
          [OTHER_PRODUCT_ID, { available: 0, nextExpiry: null }],
        ]),
      );

      const result = await svc.listCatalog();

      expect(result.map((p) => p.id)).toEqual([PRODUCT_ID, OTHER_PRODUCT_ID]);
      expect(result.map((p) => p.soldOut)).toEqual([false, true]);
    });

    it('asks the database for the visible and the exhausted ones', async () => {
      repo.find.mockImplementation(findWithFilter([]));

      await svc.listCatalog();

      const where = (repo.find.mock.calls[0][0] as any).where;
      expect((where.visibility as any).value).toEqual(['VISIBLE', 'SOLD_OUT']);
    });

    it('does not expose the cost, the profit nor the visibility of the product', async () => {
      repo.find.mockImplementation(findWithFilter([productRow()]));

      const [item] = await svc.listCatalog();

      expect(item).toEqual({
        id: PRODUCT_ID,
        name: 'Torta de chocolate',
        price: 35,
        category: null,
        soldOut: true,
        imageUrl: null,
        description: null,
        available: 0,
        nextExpiry: null,
        createdAt: new Date('2026-01-01T00:00:00Z'),
      });
    });

    it('shows the photograph and the description of the product', async () => {
      repo.find.mockImplementation(
        findWithFilter([
          productRow({
            imageUrl: '/photos/torta.webp',
            description: 'Torta de chocolate de tres capas.',
          }),
        ]),
      );

      const [item] = await svc.listCatalog();

      expect(item.imageUrl).toBe('/photos/torta.webp');
      expect(item.description).toBe('Torta de chocolate de tres capas.');
    });

    it('says how many units are left and when they expire', async () => {
      const expiresAt = new Date('2026-11-22T00:00:00Z');
      repo.find.mockImplementation(findWithFilter([productRow()]));
      stock.availabilityFor.mockImplementation(async () =>
        new Map([[PRODUCT_ID, { available: 6, nextExpiry: expiresAt }]]),
      );

      const [item] = await svc.listCatalog();

      expect(item.available).toBe(6);
      expect(item.nextExpiry).toEqual(expiresAt);
      expect(item.soldOut).toBe(false);
    });

    it('marks the product as exhausted when there is no stock left', async () => {
      repo.find.mockImplementation(findWithFilter([productRow()]));
      stock.availabilityFor.mockImplementation(async () =>
        new Map([[PRODUCT_ID, { available: 0, nextExpiry: null }]]),
      );

      const [item] = await svc.listCatalog();

      expect(item.available).toBe(0);
      expect(item.soldOut).toBe(true);
    });

    it('marks the product as exhausted when it has no production batches', async () => {
      // Every product is sold from its production: a product with no
      // batches has no units to sell, so it is exhausted.
      repo.find.mockImplementation(findWithFilter([productRow()]));

      const [item] = await svc.listCatalog();

      expect(item.available).toBe(0);
      expect(item.soldOut).toBe(true);
    });
    it('carries the category of the product', async () => {
      repo.find.mockImplementation(
        findWithFilter([
          productRow({
            categoryId: CATEGORY_ID,
            category: { id: CATEGORY_ID, name: 'Tortas', slug: 'tortas' },
          }),
        ]),
      );

      const [item] = await svc.listCatalog();

      expect(item.category).toEqual({
        id: CATEGORY_ID,
        name: 'Tortas',
        slug: 'tortas',
      });
    });

    it('shows a product without a category as a product without a category', async () => {
      repo.find.mockImplementation(findWithFilter([productRow()]));

      const [item] = await svc.listCatalog();

      expect(item.category).toBeNull();
    });
  });

  describe('findOnePublic', () => {
    it('returns the product of the public catalog', async () => {
      repo.findOne.mockResolvedValue(productRow());
      stock.availabilityFor.mockImplementation(async () =>
        new Map([[PRODUCT_ID, { available: 6, nextExpiry: null }]]),
      );

      const result = await svc.findOnePublic(PRODUCT_ID);

      expect(result).toMatchObject({
        id: PRODUCT_ID,
        name: 'Torta de chocolate',
        price: 35,
        soldOut: false,
      });
    });

    it('marks the exhausted product as sold out', async () => {
      repo.findOne.mockResolvedValue(productRow({ visibility: 'SOLD_OUT' }));

      const result = await svc.findOnePublic(PRODUCT_ID);

      expect(result.soldOut).toBe(true);
    });

    it('answers 404 for a hidden product: from the outside it does not exist', async () => {
      repo.findOne.mockResolvedValue(productRow({ visibility: 'HIDDEN' }));

      await expect(svc.findOnePublic(PRODUCT_ID)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('answers 404 for a product that does not exist', async () => {
      repo.findOne.mockResolvedValue(null);

      await expect(svc.findOnePublic(PRODUCT_ID)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('listPanel', () => {
    it('lists every product of the business, the hidden ones included', async () => {
      const rows = [
        productRow({ id: PRODUCT_ID, visibility: 'VISIBLE' }),
        productRow({ id: OTHER_PRODUCT_ID, visibility: 'HIDDEN' }),
        productRow({ id: 'sold-out-1', visibility: 'SOLD_OUT' }),
      ];
      repo.find.mockImplementation(findWithFilter(rows));

      const result = await svc.listPanel();

      expect(result.map((p) => p.id)).toEqual([
        PRODUCT_ID,
        OTHER_PRODUCT_ID,
        'sold-out-1',
      ]);
      expect(result.map((p) => p.visibility)).toEqual([
        'VISIBLE',
        'HIDDEN',
        'SOLD_OUT',
      ]);
    });

    it('calculates the cost, the price, the profit and the margin from the recipe', async () => {
      repo.find.mockImplementation(
        findWithFilter([
          productRow({
            recipe: recipe({
              totalCost: 17.5,
              suggestedPrice: 35,
              utilidad: 100,
            }),
          }),
        ]),
      );

      const [item] = await svc.listPanel();

      expect(item.cost).toBe(17.5);
      expect(item.price).toBe(35);
      // The profit is what is left after the production cost.
      expect(item.profit).toBeCloseTo(17.5, 5);
      // The margin is the utility the owner set on the recipe.
      expect(item.margin).toBe(100);
      expect(item.recipeName).toBe('Torta de chocolate 1kg');
      expect(item.createdByName).toBe('Empleado E2E');
    });

    it('shows the price the buyer is charged, not the one the recipe suggests', async () => {
      // The price of the product is the one it carries: it comes from the
      // recipe when the product is published and it is refreshed when the
      // recipe changes. The panel must show that same price, or the panel
      // and the public catalog would tell two different stories.
      repo.find.mockImplementation(
        findWithFilter([
          productRow({
            price: 30,
            recipe: recipe({
              totalCost: 17.5,
              suggestedPrice: 35,
              utilidad: 100,
            }),
          }),
        ]),
      );

      const [item] = await svc.listPanel();

      expect(item.price).toBe(30);
      expect(item.profit).toBeCloseTo(12.5, 5);
    });

    it('loads the recipe and the author of the product', async () => {
      repo.find.mockImplementation(findWithFilter([]));

      await svc.listPanel();

      expect(repo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          relations: { recipe: true, createdBy: true, category: true },
        }),
      );
    });
  });

  describe('create', () => {
    it('takes the price from the recipe and publishes the product as visible', async () => {
      recipeRepo.findOne.mockResolvedValue(recipe({ suggestedPrice: 35 }));
      repo.findOne.mockResolvedValue(productRow());

      const dto: CreateProductDto = {
        recipeId: RECIPE_ID,
        name: 'Torta de chocolate',
      } as CreateProductDto;

      const result = await svc.create(dto, VENDOR_ID);

      expect(recipeRepo.findOne).toHaveBeenCalledWith({
        where: { id: RECIPE_ID },
      });
      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          recipeId: RECIPE_ID,
          name: 'Torta de chocolate',
          price: 35,
          visibility: 'VISIBLE',
          createdById: VENDOR_ID,
        }),
      );
      expect(result.price).toBe(35);
      expect(result.visibility).toBe('VISIBLE');
    });

    it('publishes the product in the category it was sent with', async () => {
      recipeRepo.findOne.mockResolvedValue(recipe({ suggestedPrice: 35 }));
      repo.findOne.mockResolvedValue(productRow());

      await svc.create(
        {
          recipeId: RECIPE_ID,
          name: 'Torta de chocolate',
          categoryId: CATEGORY_ID,
        } as CreateProductDto,
        VENDOR_ID,
      );

      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({ categoryId: CATEGORY_ID }),
      );
    });

    it('publishes a product without a category when it is not sent with one', async () => {
      recipeRepo.findOne.mockResolvedValue(recipe({ suggestedPrice: 35 }));
      repo.findOne.mockResolvedValue(productRow());

      await svc.create(
        { recipeId: RECIPE_ID, name: 'Torta de chocolate' } as CreateProductDto,
        VENDOR_ID,
      );

      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({ categoryId: null }),
      );
    });

    it('answers 404 when the category does not exist', async () => {
      recipeRepo.findOne.mockResolvedValue(recipe({ suggestedPrice: 35 }));
      categoryRepo.findOne.mockResolvedValue(null);

      await expect(
        svc.create(
          {
            recipeId: RECIPE_ID,
            name: 'Torta de chocolate',
            categoryId: CATEGORY_ID,
          } as CreateProductDto,
          VENDOR_ID,
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repo.create).not.toHaveBeenCalled();
    });

    it('ignores a price sent by the client: the price comes from the recipe', async () => {
      recipeRepo.findOne.mockResolvedValue(recipe({ suggestedPrice: 35 }));
      repo.findOne.mockResolvedValue(productRow());

      await svc.create(
        {
          recipeId: RECIPE_ID,
          name: 'Torta de chocolate',
          price: 999,
        } as unknown as CreateProductDto,
        VENDOR_ID,
      );

      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({ price: 35 }),
      );
    });

    it('answers 404 when the recipe does not exist', async () => {
      recipeRepo.findOne.mockResolvedValue(null);

      await expect(
        svc.create(
          { recipeId: RECIPE_ID, name: 'Torta' } as CreateProductDto,
          VENDOR_ID,
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repo.create).not.toHaveBeenCalled();
    });
  });

  describe('updateListing', () => {
    it('changes the name and nothing else', async () => {
      const row = productRow();
      repo.findOne.mockResolvedValue(row);

      const result = await svc.updateListing(PRODUCT_ID, {
        name: 'Torta de chocolate Trufa',
      });

      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          id: PRODUCT_ID,
          name: 'Torta de chocolate Trufa',
          price: 35,
          visibility: 'VISIBLE',
        }),
      );
      expect(result.name).toBe('Torta de chocolate Trufa');
      expect(result.price).toBe(35);
    });

    it('saves the photograph and the description of the product', async () => {
      repo.findOne.mockResolvedValue(productRow());

      const result = await svc.updateListing(PRODUCT_ID, {
        imageUrl: '/photos/torta.webp',
        description: 'Torta de chocolate de tres capas.',
      });

      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          id: PRODUCT_ID,
          imageUrl: '/photos/torta.webp',
          description: 'Torta de chocolate de tres capas.',
        }),
      );
      expect(result.imageUrl).toBe('/photos/torta.webp');
      expect(result.description).toBe('Torta de chocolate de tres capas.');
    });

    it('moves the product to another category', async () => {
      repo.findOne.mockResolvedValue(productRow());

      const result = await svc.updateListing(PRODUCT_ID, {
        categoryId: CATEGORY_ID,
      });

      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ id: PRODUCT_ID, categoryId: CATEGORY_ID }),
      );
      expect(result.category).toEqual({
        id: CATEGORY_ID,
        name: 'Tortas',
        slug: 'tortas',
      });
    });

    it('takes the category away when it is sent as null', async () => {
      repo.findOne.mockResolvedValue(
        productRow({
          categoryId: CATEGORY_ID,
          category: { id: CATEGORY_ID, name: 'Tortas', slug: 'tortas' },
        }),
      );

      const result = await svc.updateListing(PRODUCT_ID, { categoryId: null });

      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ id: PRODUCT_ID, categoryId: null }),
      );
      expect(result.category).toBeNull();
    });

    it('refuses a listing that only repeats the category the product already has', async () => {
      repo.findOne.mockResolvedValue(
        productRow({
          categoryId: CATEGORY_ID,
          category: { id: CATEGORY_ID, name: 'Tortas', slug: 'tortas' },
        }),
      );

      await expect(
        svc.updateListing(PRODUCT_ID, { categoryId: CATEGORY_ID }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('answers 404 when the category does not exist', async () => {
      repo.findOne.mockResolvedValue(productRow());
      categoryRepo.findOne.mockResolvedValue(null);

      await expect(
        svc.updateListing(PRODUCT_ID, { categoryId: CATEGORY_ID }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('refuses a listing that carries no change at all', async () => {
      repo.findOne.mockResolvedValue(productRow());

      await expect(svc.updateListing(PRODUCT_ID, {})).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('answers 404 when the product does not exist', async () => {
      repo.findOne.mockResolvedValue(null);

      await expect(
        svc.updateListing(PRODUCT_ID, { name: 'Torta' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('setVisibility', () => {
    it('saves the new visibility of the product', async () => {
      repo.findOne.mockResolvedValue(productRow());

      const result = await svc.setVisibility(PRODUCT_ID, {
        visibility: 'SOLD_OUT',
      });

      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ id: PRODUCT_ID, visibility: 'SOLD_OUT' }),
      );
      expect(result.visibility).toBe('SOLD_OUT');
      expect(result.soldOut).toBe(true);
    });

    it('brings a hidden product back to the catalog', async () => {
      repo.findOne.mockResolvedValue(productRow({ visibility: 'HIDDEN' }));
      stock.availabilityFor.mockImplementation(async () =>
        new Map([[PRODUCT_ID, { available: 6, nextExpiry: null }]]),
      );

      const result = await svc.setVisibility(PRODUCT_ID, {
        visibility: 'VISIBLE',
      });

      expect(result.visibility).toBe('VISIBLE');
      expect(result.soldOut).toBe(false);
    });

    it('answers 404 when the product does not exist', async () => {
      repo.findOne.mockResolvedValue(null);

      await expect(
        svc.setVisibility(PRODUCT_ID, { visibility: 'HIDDEN' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('repriceByRecipe', () => {
    it('refreshes the price of the products made with the recipe', async () => {
      const stale = productRow({ id: PRODUCT_ID, price: 20 });
      const fresh = productRow({ id: OTHER_PRODUCT_ID, price: 35 });
      repo.find.mockImplementation(async () => [stale, fresh]);

      await svc.repriceByRecipe(RECIPE_ID, 35);

      expect(repo.find).toHaveBeenCalledWith({
        where: { recipeId: RECIPE_ID },
      });
      expect(repo.save).toHaveBeenCalledTimes(1);
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ id: PRODUCT_ID, price: 35 }),
      );
    });

    it('does not touch the products that already have that price', async () => {
      const fresh = productRow({ id: PRODUCT_ID, price: 35 });
      repo.find.mockImplementation(async () => [fresh]);

      await svc.repriceByRecipe(RECIPE_ID, 35);

      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('assertOrderable', () => {
    it('returns the product when it is visible', async () => {
      const row = productRow();
      repo.findOne.mockResolvedValue(row);

      await expect(svc.assertOrderable(PRODUCT_ID)).resolves.toBe(row);
    });

    it('answers 404 for a hidden product', async () => {
      repo.findOne.mockResolvedValue(productRow({ visibility: 'HIDDEN' }));

      await expect(svc.assertOrderable(PRODUCT_ID)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('refuses an exhausted product', async () => {
      repo.findOne.mockResolvedValue(productRow({ visibility: 'SOLD_OUT' }));

      await expect(svc.assertOrderable(PRODUCT_ID)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(svc.assertOrderable(PRODUCT_ID)).rejects.toThrow(
        'Este producto está agotado',
      );
    });

    it('answers 404 for a product that does not exist', async () => {
      repo.findOne.mockResolvedValue(null);

      await expect(svc.assertOrderable(PRODUCT_ID)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});
