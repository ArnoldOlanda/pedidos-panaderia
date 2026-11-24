import { BadRequestException } from '@nestjs/common';
import { StockService } from './stock.service';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The service
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'REPO',
}));

const PRODUCT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORDER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const DAY = 24 * 60 * 60 * 1000;

const batchRow = (
  overrides: Partial<{
    id: string;
    productId: string;
    quantity: number;
    producedAt: Date;
    expiresAt: Date;
  }> = {},
) => ({
  id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  productId: PRODUCT_ID,
  quantity: 10,
  producedAt: new Date(),
  expiresAt: new Date(Date.now() + 3 * DAY),
  ...overrides,
});

const allocationRow = (
  overrides: Partial<{
    id: string;
    orderId: string;
    batchId: string;
    quantity: number;
    delivered: boolean;
  }> = {},
) => ({
  id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  orderId: ORDER_ID,
  batchId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  quantity: 1,
  delivered: false,
  ...overrides,
});

describe('StockService', () => {
  let svc: StockService;

  const batches: ReturnType<typeof batchRow>[] = [];
  const allocations: ReturnType<typeof allocationRow>[] = [];
  const saved: unknown[] = [];

  // The manager is the transaction the order opens: the batches come
  // sorted by expiration, the way the query asks for them.
  const manager = {
    find: jest.fn(async (entity: { name: string }) => {
      if (entity.name === 'ProductionBatch') {
        return [...batches].sort(
          (a, b) => a.expiresAt.getTime() - b.expiresAt.getTime(),
        );
      }
      return allocations;
    }),
    create: jest.fn((_entity: unknown, row: unknown) => row),
    save: jest.fn(async (_entity: unknown, rows: unknown[]) => {
      saved.push(...rows);
      return rows;
    }),
  };

  const batchRepo = { find: jest.fn(async () => batches) };
  const allocationRepo = { find: jest.fn(async () => allocations) };

  beforeEach(() => {
    batches.length = 0;
    allocations.length = 0;
    saved.length = 0;
    jest.clearAllMocks();
    svc = new StockService(batchRepo as never, allocationRepo as never);
  });

  it('reserves from the batch that expires first', async () => {
    // Two batches of the same product: the one that expires sooner has to
    // go first, because that is the one that is about to be thrown away.
    batches.push(
      batchRow({
        id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        quantity: 3,
        expiresAt: new Date(Date.now() + 5 * DAY),
      }),
      batchRow({
        id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        quantity: 4,
        expiresAt: new Date(Date.now() + 2 * DAY),
      }),
    );

    await svc.reserve(manager as never, ORDER_ID, PRODUCT_ID, 2);

    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      orderId: ORDER_ID,
      batchId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      quantity: 2,
    });
  });

  it('rejects the order and reserves nothing when the stock is not enough', async () => {
    batches.push(batchRow({ quantity: 1 }));

    await expect(
      svc.reserve(manager as never, ORDER_ID, PRODUCT_ID, 2),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(saved).toHaveLength(0);
  });

  it('does not sell the units of an expired batch', async () => {
    batches.push(
      batchRow({ quantity: 10, expiresAt: new Date(Date.now() - DAY) }),
      batchRow({
        id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        quantity: 1,
        expiresAt: new Date(Date.now() + DAY),
      }),
    );

    await expect(
      svc.reserve(manager as never, ORDER_ID, PRODUCT_ID, 2),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(saved).toHaveLength(0);
  });

  it('does not offer the units that are already reserved', async () => {
    batches.push(batchRow({ quantity: 10 }));
    allocations.push(allocationRow({ quantity: 9 }));

    await expect(
      svc.reserve(manager as never, ORDER_ID, PRODUCT_ID, 2),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(saved).toHaveLength(0);
  });

  it('reserves across the batches it needs, from the first to the last', async () => {
    batches.push(
      batchRow({
        id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        quantity: 3,
        expiresAt: new Date(Date.now() + 5 * DAY),
      }),
      batchRow({
        id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        quantity: 4,
        expiresAt: new Date(Date.now() + 2 * DAY),
      }),
    );

    await svc.reserve(manager as never, ORDER_ID, PRODUCT_ID, 5);

    expect(saved).toHaveLength(2);
    expect(saved[0]).toMatchObject({
      batchId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      quantity: 4,
    });
    expect(saved[1]).toMatchObject({
      batchId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      quantity: 1,
    });
  });

  it('tells what is available and what expires next', async () => {
    batches.push(
      batchRow({
        id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        quantity: 3,
        expiresAt: new Date(Date.now() + 5 * DAY),
      }),
      batchRow({
        id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        quantity: 4,
        expiresAt: new Date(Date.now() + 2 * DAY),
      }),
    );
    allocations.push(
      allocationRow({ batchId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', quantity: 1 }),
    );

    const availability = await svc.availabilityFor([PRODUCT_ID]);

    expect(availability.get(PRODUCT_ID)).toMatchObject({ available: 6 });
    expect(availability.get(PRODUCT_ID)?.nextExpiry?.getTime()).toBe(
      batches[1].expiresAt.getTime(),
    );
  });

  it('does not count an expired batch in what is available', async () => {
    batches.push(
      batchRow({
        id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        quantity: 10,
        expiresAt: new Date(Date.now() - DAY),
      }),
      batchRow({
        id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        quantity: 2,
        expiresAt: new Date(Date.now() + 2 * DAY),
      }),
    );

    const availability = await svc.availabilityFor([PRODUCT_ID]);

    expect(availability.get(PRODUCT_ID)).toMatchObject({ available: 2 });
  });
});
