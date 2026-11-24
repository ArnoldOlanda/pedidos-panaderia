import { ValidationPipe } from '@nestjs/common';
import type { ExecutionContext, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The service
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'REPO',
}));

const INGREDIENT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const BUYER = {
  id: 'buyer-1',
  role: 'BUYER' as const,
  businessId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  sid: 'session-1',
  tv: 1,
  emailVerified: true,
};

const EMPLOYEE = {
  id: 'employee-1',
  role: 'EMPLOYEE' as const,
  businessId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  sid: 'session-2',
  tv: 1,
  emailVerified: true,
};

const OWNER = {
  id: 'owner-1',
  role: 'OWNER' as const,
  businessId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  sid: 'session-3',
  tv: 1,
  emailVerified: true,
};

const ITEM = {
  id: INGREDIENT_ID,
  name: 'Harina',
  usageUnit: 'G',
  purchaseUnit: 'KG',
  conversionFactor: 1000,
  purchasePrice: 6.5,
  stock: 1000,
  stockInPurchaseUnits: 1,
  minStock: 2000,
  suggestedMinStock: 1000,
  isBelowMinimum: true,
  unitValue: 6.5,
  lastPurchasedAt: '2026-11-19T00:00:00.000Z',
  lastPurchasePrice: 6.5,
};

const INVENTORY = {
  items: [ITEM],
  totalValue: 6.5,
  lowStockCount: 1,
  purchaseSuggestion: [
    {
      ingredientId: INGREDIENT_ID,
      ingredientName: 'Harina',
      purchaseUnit: 'KG',
      quantity: 3,
      unitPrice: 6.5,
      currentStock: 1000,
      minStock: 2000,
    },
  ],
};

/**
 * The routes of the inventory.
 *
 * The team reads the inventory; the minimum is the owner's number.
 */
describe('the routes of the inventory', () => {
  let app: INestApplication;
  let currentUser: typeof BUYER | typeof EMPLOYEE | typeof OWNER | null;

  const service = {
    overview: jest.fn(),
    setMinStock: jest.fn(),
    movements: jest.fn(),
    waste: jest.fn(),
    count: jest.fn(),
    listCounts: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [InventoryController],
      providers: [{ provide: InventoryService, useValue: service }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          context.switchToHttp().getRequest().user = currentUser;
          return true;
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    // The same pipe of the application, so the DTO is really validated.
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    currentUser = null;
    service.overview.mockReset();
    service.setMinStock.mockReset();
    service.movements.mockReset();
    service.waste.mockReset();
    service.count.mockReset();
    service.listCounts.mockReset();
  });

  it('serves the inventory to the staff of the business', async () => {
    currentUser = OWNER;
    service.overview.mockResolvedValue(INVENTORY);

    const response = await request(app.getHttpServer())
      .get('/inventory')
      .expect(200);

    expect(response.body).toEqual(INVENTORY);
    expect(service.overview).toHaveBeenCalled();
  });

  it('serves the inventory to the employee', async () => {
    currentUser = EMPLOYEE;
    service.overview.mockResolvedValue(INVENTORY);

    await request(app.getHttpServer()).get('/inventory').expect(200);

    expect(service.overview).toHaveBeenCalled();
  });

  it('keeps the inventory away from the buyer', async () => {
    currentUser = BUYER;

    await request(app.getHttpServer()).get('/inventory').expect(403);
    expect(service.overview).not.toHaveBeenCalled();
  });

  it('serves the ledger of movements to the staff', async () => {
    currentUser = EMPLOYEE;
    service.movements.mockResolvedValue([]);

    const response = await request(app.getHttpServer())
      .get('/inventory/movements')
      .expect(200);

    expect(response.body).toEqual([]);
    expect(service.movements).toHaveBeenCalled();
  });

  it('keeps the ledger away from the buyer', async () => {
    currentUser = BUYER;

    await request(app.getHttpServer()).get('/inventory/movements').expect(403);
    expect(service.movements).not.toHaveBeenCalled();
  });

  it('passes the filters of the ledger to the service', async () => {
    currentUser = OWNER;
    service.movements.mockResolvedValue([]);

    await request(app.getHttpServer())
      .get('/inventory/movements?type=WASTE&from=2026-11-01')
      .expect(200);

    expect(service.movements).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'WASTE', from: '2026-11-01' }),
    );
  });

  it('refuses a filter that is not a movement', async () => {
    currentUser = OWNER;

    await request(app.getHttpServer())
      .get('/inventory/movements?type=OTRO')
      .expect(400);
    expect(service.movements).not.toHaveBeenCalled();
  });

  it('lets the owner register a waste', async () => {
    currentUser = OWNER;
    service.waste.mockResolvedValue({
      id: 'waste-1',
      ingredientId: INGREDIENT_ID,
      ingredientName: 'Harina',
      quantity: 500,
      unitCost: 0.005,
      totalCost: 2.5,
      reason: 'Derrame',
      notes: null,
      createdById: OWNER.id,
      createdAt: '2026-11-21T00:00:00.000Z',
    });

    const response = await request(app.getHttpServer())
      .post('/inventory/waste')
      .send({ ingredientId: INGREDIENT_ID, quantity: 500, reason: 'Derrame' })
      .expect(201);

    expect(response.body).toEqual(
      expect.objectContaining({ quantity: 500, reason: 'Derrame' }),
    );
    expect(service.waste).toHaveBeenCalledWith(
      expect.objectContaining({
        ingredientId: INGREDIENT_ID,
        quantity: 500,
        reason: 'Derrame',
      }),
      OWNER.id,
    );
  });

  it('does not let the employee register a waste', async () => {
    currentUser = EMPLOYEE;

    await request(app.getHttpServer())
      .post('/inventory/waste')
      .send({ ingredientId: INGREDIENT_ID, quantity: 500, reason: 'Derrame' })
      .expect(403);
    expect(service.waste).not.toHaveBeenCalled();
  });

  it('refuses a waste without a reason', async () => {
    currentUser = OWNER;

    await request(app.getHttpServer())
      .post('/inventory/waste')
      .send({ ingredientId: INGREDIENT_ID, quantity: 500 })
      .expect(400);
    expect(service.waste).not.toHaveBeenCalled();
  });

  it('lets the owner register a count', async () => {
    currentUser = OWNER;
    service.count.mockResolvedValue({
      id: 'count-1',
      countedAt: '2026-11-21T00:00:00.000Z',
      notes: null,
      createdById: OWNER.id,
      createdAt: '2026-11-21T00:00:00.000Z',
      lines: [],
      totalDifference: 0,
    });

    await request(app.getHttpServer())
      .post('/inventory/counts')
      .send({ lines: [{ ingredientId: INGREDIENT_ID, countedQuantity: 2500 }] })
      .expect(201);

    expect(service.count).toHaveBeenCalledWith(
      expect.objectContaining({
        lines: [{ ingredientId: INGREDIENT_ID, countedQuantity: 2500 }],
      }),
      OWNER.id,
    );
  });

  it('does not let the employee register a count', async () => {
    currentUser = EMPLOYEE;

    await request(app.getHttpServer())
      .post('/inventory/counts')
      .send({ lines: [{ ingredientId: INGREDIENT_ID, countedQuantity: 2500 }] })
      .expect(403);
    expect(service.count).not.toHaveBeenCalled();
  });

  it('refuses a count without lines', async () => {
    currentUser = OWNER;

    await request(app.getHttpServer())
      .post('/inventory/counts')
      .send({ lines: [] })
      .expect(400);
    expect(service.count).not.toHaveBeenCalled();
  });

  it('lets the owner set the minimum of an ingredient', async () => {
    currentUser = OWNER;
    service.setMinStock.mockResolvedValue(ITEM);

    const response = await request(app.getHttpServer())
      .patch(`/inventory/ingredients/${INGREDIENT_ID}`)
      .send({ minStock: 2000 })
      .expect(200);

    expect(response.body).toEqual(ITEM);
    expect(service.setMinStock).toHaveBeenCalledWith(INGREDIENT_ID, 2000);
  });

  it('does not let the employee set the minimum', async () => {
    currentUser = EMPLOYEE;

    await request(app.getHttpServer())
      .patch(`/inventory/ingredients/${INGREDIENT_ID}`)
      .send({ minStock: 2000 })
      .expect(403);
    expect(service.setMinStock).not.toHaveBeenCalled();
  });

  it('refuses a negative minimum', async () => {
    currentUser = OWNER;

    await request(app.getHttpServer())
      .patch(`/inventory/ingredients/${INGREDIENT_ID}`)
      .send({ minStock: -1 })
      .expect(400);
    expect(service.setMinStock).not.toHaveBeenCalled();
  });

  it('refuses a minimum that is not a number', async () => {
    currentUser = OWNER;

    await request(app.getHttpServer())
      .patch(`/inventory/ingredients/${INGREDIENT_ID}`)
      .send({ minStock: 'mucho' })
      .expect(400);
    expect(service.setMinStock).not.toHaveBeenCalled();
  });

  it('refuses an ingredient that is not an id', async () => {
    currentUser = OWNER;

    await request(app.getHttpServer())
      .patch('/inventory/ingredients/not-an-uuid')
      .send({ minStock: 2000 })
      .expect(400);
    expect(service.setMinStock).not.toHaveBeenCalled();
  });
});
