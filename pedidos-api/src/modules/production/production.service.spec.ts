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
const STAFF_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const BUSINESS_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

const DAY = 24 * 60 * 60 * 1000;

const productRow = (
  overrides: Partial<{
    id: string;
    name: string;
    businessId: string;
    recipeId: string;
    recipe: { id: string; name: string; shelfLifeDays: number | null };
    createdBy: { id: string; businessId: string };
  }> = {},
) => ({
  id: PRODUCT_ID,
  name: 'Torta de chocolate',
  businessId: BUSINESS_ID,
  recipeId: RECIPE_ID,
  recipe: { id: RECIPE_ID, name: 'Torta de chocolate 1kg', shelfLifeDays: null },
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

  const staff = { id: STAFF_ID, businessId: BUSINESS_ID };

  beforeEach(() => {
    jest.clearAllMocks();
    productRepo.findOne.mockResolvedValue(productRow());
    allocationRepo.count.mockResolvedValue(0);
    svc = new ProductionService(
      productRepo as never,
      batchRepo as never,
      allocationRepo as never,
    );
  });

  it('takes the expiration of the recipe when the batch does not bring one', async () => {
    productRepo.findOne.mockResolvedValue(
      productRow({
        recipe: { id: RECIPE_ID, name: 'Torta de chocolate 1kg', shelfLifeDays: 3 },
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
        recipe: { id: RECIPE_ID, name: 'Torta de chocolate 1kg', shelfLifeDays: 3 },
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
