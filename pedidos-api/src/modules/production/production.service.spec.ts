import { BadRequestException, ConflictException } from '@nestjs/common';
import { ProductionService } from './production.service';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The service
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'REPO',
}));

const PRODUCT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const RECIPE_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const BATCH_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const INGREDIENT_ID = '12121212-1212-4121-8121-121212121212';
const STAFF_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const BUSINESS_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

const DAY = 24 * 60 * 60 * 1000;

const productRow = (
  overrides: Partial<{
    id: string;
    name: string;
    businessId: string;
    recipeId: string;
    recipe: {
      id: string;
      name: string;
      shelfLifeDays: number | null;
      ingredients: { ingredientId: string; quantityUsed: number }[];
    };
    createdBy: { id: string; businessId: string };
  }> = {},
) => ({
  id: PRODUCT_ID,
  name: 'Torta de chocolate',
  businessId: BUSINESS_ID,
  recipeId: RECIPE_ID,
  recipe: {
    id: RECIPE_ID,
    name: 'Torta de chocolate 1kg',
    shelfLifeDays: null,
    ingredients: [],
  },
  createdBy: { id: STAFF_ID, businessId: BUSINESS_ID },
  ...overrides,
});

describe('ProductionService', () => {
  let svc: ProductionService;

  const productRepo = { findOne: jest.fn() };
  const batchRepo = {
    create: jest.fn((row: unknown) => row),
    save: jest.fn(async (row: unknown) => row),
    find: jest.fn(async () => []),
    findOne: jest.fn(),
    remove: jest.fn(async () => undefined),
  };
  const allocationRepo = { count: jest.fn(async () => 0), find: jest.fn(async () => []) };
  // The inventory: the batch takes the ingredients of the recipe from it.
  const inventory = { consume: jest.fn(async () => undefined) };
  // The transaction of the batch: it and its consumption are written
  // together.
  const manager = {
    save: jest.fn(async (_entity: unknown, row: any) => ({ ...row, id: BATCH_ID })),
  };
  const dataSource = {
    transaction: jest.fn(
      async (work: (m: typeof manager) => Promise<unknown>) => work(manager),
    ),
  };

  const staff = { id: STAFF_ID, businessId: BUSINESS_ID };

  beforeEach(() => {
    jest.clearAllMocks();
    inventory.consume.mockReset();
    inventory.consume.mockImplementation(async () => undefined);
    productRepo.findOne.mockResolvedValue(productRow());
    allocationRepo.count.mockResolvedValue(0);
    svc = new ProductionService(
      productRepo as never,
      batchRepo as never,
      allocationRepo as never,
      inventory as never,
      dataSource as never,
    );
  });

  it('takes the ingredients of the recipe: the recipe times the units of the batch', async () => {
    productRepo.findOne.mockResolvedValue(
      productRow({
        recipe: {
          id: RECIPE_ID,
          name: 'Torta de chocolate 1kg',
          shelfLifeDays: 3,
          ingredients: [{ ingredientId: INGREDIENT_ID, quantityUsed: 500 }],
        },
      }),
    );

    await svc.create(
      { productId: PRODUCT_ID, quantity: 12, expiresAt: new Date() },
      staff,
    );

    expect(inventory.consume).toHaveBeenCalledWith(
      manager,
      BATCH_ID,
      [{ ingredientId: INGREDIENT_ID, quantity: 500 * 12 }],
    );
  });

  it('does not create the batch when the ingredients are missing', async () => {
    productRepo.findOne.mockResolvedValue(
      productRow({
        recipe: {
          id: RECIPE_ID,
          name: 'Torta de chocolate 1kg',
          shelfLifeDays: 3,
          ingredients: [{ ingredientId: INGREDIENT_ID, quantityUsed: 500 }],
        },
      }),
    );
    inventory.consume.mockImplementation(async () => {
      throw new BadRequestException('No hay stock de Harina: faltan 500 G');
    });

    await expect(
      svc.create(
        { productId: PRODUCT_ID, quantity: 12, expiresAt: new Date() },
        staff,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('takes the expiration of the recipe when the batch does not bring one', async () => {
    productRepo.findOne.mockResolvedValue(
      productRow({
        recipe: {
          id: RECIPE_ID,
          name: 'Torta de chocolate 1kg',
          shelfLifeDays: 3,
          ingredients: [],
        },
      }),
    );
    const producedAt = new Date('2026-11-19T08:00:00.000Z');

    const batch = await svc.create(
      { productId: PRODUCT_ID, quantity: 12, producedAt },
      staff,
    );

    expect(batch.expiresAt.getTime()).toBe(producedAt.getTime() + 3 * DAY);
  });

  it('refuses a batch without expiration when the recipe does not have one either', async () => {
    await expect(
      svc.create(
        { productId: PRODUCT_ID, quantity: 12, producedAt: new Date() },
        staff,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('keeps the expiration written on the batch even if the recipe has one', async () => {
    productRepo.findOne.mockResolvedValue(
      productRow({
        recipe: {
          id: RECIPE_ID,
          name: 'Torta de chocolate 1kg',
          shelfLifeDays: 3,
          ingredients: [],
        },
      }),
    );
    const expiresAt = new Date('2026-12-01T08:00:00.000Z');

    const batch = await svc.create(
      {
        productId: PRODUCT_ID,
        quantity: 12,
        producedAt: new Date('2026-11-19T08:00:00.000Z'),
        expiresAt,
      },
      staff,
    );

    expect(batch.expiresAt.getTime()).toBe(expiresAt.getTime());
  });

  it('refuses to remove a batch that already has reservations', async () => {
    batchRepo.findOne.mockResolvedValue({ id: BATCH_ID, businessId: BUSINESS_ID });
    allocationRepo.count.mockResolvedValue(3);

    await expect(svc.remove(BATCH_ID, staff)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(batchRepo.remove).not.toHaveBeenCalled();
  });

  it('refuses to touch a batch of another business', async () => {
    batchRepo.findOne.mockResolvedValue({
      id: BATCH_ID,
      businessId: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
    });

    await expect(svc.remove(BATCH_ID, staff)).rejects.toThrow();
    expect(batchRepo.remove).not.toHaveBeenCalled();
  });
});
