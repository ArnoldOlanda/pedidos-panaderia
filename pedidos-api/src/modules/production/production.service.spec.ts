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
    find: jest.fn(async (): Promise<any[]> => []),
    findOne: jest.fn(),
    remove: jest.fn(async () => undefined),
  };
  const allocationRepo = {
    count: jest.fn(async () => 0),
    find: jest.fn(async (): Promise<any[]> => []),
  };
  // The production that was written off.
  const batchWasteRepo = {
    find: jest.fn(async (): Promise<any[]> => []),
    create: jest.fn((row: unknown) => row),
    save: jest.fn(async (row: any) => ({ ...row, id: 'waste-1' })),
  };
  // The lines of the orders: the money of what was sold.
  const orderItemRepo = { find: jest.fn(async (): Promise<any[]> => []) };
  // The inventory: the batch takes the ingredients of the recipe from it.
  const inventory = {
    consume: jest.fn(async () => undefined),
    batchRealCosts: jest.fn(async () => new Map<string, number>()),
  };
  // The transaction of the batch: it and its consumption are written
  // together.
  const manager = {
    save: jest.fn(async (_entity: unknown, row: any) => ({
      ...row,
      id: BATCH_ID,
    })),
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
      batchWasteRepo as never,
      orderItemRepo as never,
      inventory as never,
      dataSource as never,
    );
  });

  describe('writeOffBatch', () => {
    const batchRow = (overrides: Record<string, unknown> = {}) => ({
      id: BATCH_ID,
      businessId: BUSINESS_ID,
      productId: PRODUCT_ID,
      product: { name: 'Torta de chocolate' },
      quantity: 10,
      producedAt: new Date('2026-11-20T00:00:00Z'),
      expiresAt: new Date('2026-11-27T00:00:00Z'),
      createdById: STAFF_ID,
      createdAt: new Date('2026-11-20T00:00:00Z'),
      ...overrides,
    });

    it('writes off the units and puts the real cost of them in numbers', async () => {
      batchRepo.findOne.mockResolvedValue(batchRow());
      allocationRepo.find.mockImplementation(async () => []);
      batchWasteRepo.find.mockImplementation(async () => []);
      inventory.batchRealCosts.mockImplementation(
        async () => new Map([[BATCH_ID, 50]]),
      );

      const waste = await svc.writeOffBatch(
        BATCH_ID,
        { quantity: 2, reason: 'Vencido' },
        staff,
      );

      // The batch of 10 units cost 50: each unit cost 5.
      expect(waste).toEqual(
        expect.objectContaining({
          batchId: BATCH_ID,
          productName: 'Torta de chocolate',
          quantity: 2,
          reason: 'Vencido',
          realCost: 10,
        }),
      );
    });

    it('refuses to write off units that are not there', async () => {
      batchRepo.findOne.mockResolvedValue(batchRow({ quantity: 3 }));
      allocationRepo.find.mockImplementation(async () => [
        {
          batchId: BATCH_ID,
          orderId: 'order-1',
          quantity: 2,
          delivered: false,
        },
      ]);
      batchWasteRepo.find.mockImplementation(async () => []);

      await expect(
        svc.writeOffBatch(BATCH_ID, { quantity: 2, reason: 'Roto' }, staff),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('costReport', () => {
    it('says what the production really cost and what it sold for', async () => {
      batchRepo.find.mockImplementation(async () => [
        {
          id: BATCH_ID,
          businessId: BUSINESS_ID,
          productId: PRODUCT_ID,
          product: { name: 'Torta de chocolate' },
          quantity: 10,
          producedAt: new Date('2026-11-20T00:00:00Z'),
          expiresAt: new Date('2026-11-27T00:00:00Z'),
          createdById: STAFF_ID,
          createdAt: new Date('2026-11-20T00:00:00Z'),
        },
      ]);
      allocationRepo.find.mockImplementation(async () => [
        {
          batchId: BATCH_ID,
          orderId: 'order-1',
          quantity: 4,
          delivered: true,
        },
      ]);
      batchWasteRepo.find.mockImplementation(async () => [
        { batchId: BATCH_ID, quantity: 1, realCost: 5 },
      ]);
      orderItemRepo.find.mockImplementation(async () => [
        {
          orderId: 'order-1',
          productId: PRODUCT_ID,
          quantity: 4,
          unitPrice: 20,
        },
      ]);
      inventory.batchRealCosts.mockImplementation(
        async () => new Map([[BATCH_ID, 50]]),
      );

      const rows = await svc.costReport(staff);

      expect(rows).toHaveLength(1);
      expect(rows[0]).toEqual(
        expect.objectContaining({
          productId: PRODUCT_ID,
          productName: 'Torta de chocolate',
          batches: 1,
          producedUnits: 10,
          soldUnits: 4,
          wastedUnits: 1,
          availableUnits: 5,
          realCost: 50,
          realCostPerUnit: 5,
          costOfSoldUnits: 20,
          revenue: 80,
          wasteCost: 5,
          realMargin: 80 - 20 - 5,
        }),
      );
    });

    it('has nothing to say when nothing was produced', async () => {
      batchRepo.find.mockImplementation(async () => []);

      expect(await svc.costReport(staff)).toEqual([]);
    });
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

    expect(inventory.consume).toHaveBeenCalledWith(manager, BATCH_ID, [
      { ingredientId: INGREDIENT_ID, quantity: 500 * 12 },
    ]);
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
    batchRepo.findOne.mockResolvedValue({
      id: BATCH_ID,
      businessId: BUSINESS_ID,
    });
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
