import { ValidationPipe } from '@nestjs/common';
import type { ExecutionContext, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PurchasesController } from './purchases.controller';
import { PurchasesService } from './purchases.service';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The service
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'REPO',
}));

const INGREDIENT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SUPPLIER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ORDER_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

const BUYER = {
  id: 'buyer-1',
  role: 'BUYER' as const,
  businessId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  sid: 'session-1',
  tv: 1,
  emailVerified: true,
};

const OWNER = {
  id: 'owner-1',
  role: 'OWNER' as const,
  businessId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  sid: 'session-2',
  tv: 1,
  emailVerified: true,
};

const ORDER_VIEW = {
  id: ORDER_ID,
  purchasedAt: '2026-11-19T00:00:00.000Z',
  supplierId: SUPPLIER_ID,
  supplierName: 'Panadería',
  notes: null,
  lines: [
    {
      id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      ingredientId: INGREDIENT_ID,
      ingredientName: 'Harina',
      quantity: 3000,
      unitPrice: 0.0065,
      purchaseQuantity: 3,
      purchaseUnitPrice: 6.5,
      lineTotal: 19.5,
    },
  ],
  total: 19.5,
  createdById: OWNER.id,
  createdByName: 'Ana',
  createdAt: '2026-11-19T00:00:00.000Z',
};

/**
 * The routes of the purchases, on a real Nest application.
 *
 * A purchase is a document of the business: the team reads it and the team
 * writes it. The buyer stays out of it.
 */
describe('the routes of the purchases', () => {
  let app: INestApplication;
  let currentUser: typeof BUYER | typeof OWNER | null;

  const service = {
    create: jest.fn(),
    list: jest.fn(),
    findOne: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [PurchasesController],
      providers: [{ provide: PurchasesService, useValue: service }],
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
    service.create.mockReset();
    service.list.mockReset();
    service.findOne.mockReset();
  });

  it('serves the purchases to the staff of the business', async () => {
    currentUser = OWNER;
    service.list.mockResolvedValue([ORDER_VIEW]);

    const response = await request(app.getHttpServer())
      .get('/purchases')
      .expect(200);

    expect(response.body).toEqual([ORDER_VIEW]);
    expect(service.list).toHaveBeenCalled();
  });

  it('passes the filters of the board to the service', async () => {
    currentUser = OWNER;
    service.list.mockResolvedValue([]);

    await request(app.getHttpServer())
      .get(`/purchases?supplierId=${SUPPLIER_ID}&from=2026-11-01&to=2026-11-30`)
      .expect(200);

    expect(service.list).toHaveBeenCalledWith(
      expect.objectContaining({
        supplierId: SUPPLIER_ID,
        from: '2026-11-01',
        to: '2026-11-30',
      }),
    );
  });

  it('refuses a filter that is not a day', async () => {
    currentUser = OWNER;

    await request(app.getHttpServer()).get('/purchases?from=ayer').expect(400);

    expect(service.list).not.toHaveBeenCalled();
  });

  it('serves one purchase', async () => {
    currentUser = OWNER;
    service.findOne.mockResolvedValue(ORDER_VIEW);

    const response = await request(app.getHttpServer())
      .get(`/purchases/${ORDER_ID}`)
      .expect(200);

    expect(response.body).toEqual(ORDER_VIEW);
    expect(service.findOne).toHaveBeenCalledWith(ORDER_ID);
  });

  it('keeps the purchases away from the buyer', async () => {
    currentUser = BUYER;

    await request(app.getHttpServer()).get('/purchases').expect(403);
    expect(service.list).not.toHaveBeenCalled();
  });

  it('registers a purchase with its lines', async () => {
    currentUser = OWNER;
    service.create.mockResolvedValue(ORDER_VIEW);

    const response = await request(app.getHttpServer())
      .post('/purchases')
      .send({
        purchasedAt: '2026-11-19T00:00:00.000Z',
        supplierId: SUPPLIER_ID,
        notes: 'Compra de la semana',
        lines: [{ ingredientId: INGREDIENT_ID, quantity: 3, unitPrice: 6.5 }],
      })
      .expect(201);

    expect(response.body).toEqual(ORDER_VIEW);
    expect(service.create).toHaveBeenCalledWith(
      expect.objectContaining({
        supplierId: SUPPLIER_ID,
        notes: 'Compra de la semana',
        lines: [
          expect.objectContaining({
            ingredientId: INGREDIENT_ID,
            quantity: 3,
            unitPrice: 6.5,
          }),
        ],
      }),
      OWNER.id,
    );
  });

  it('refuses a purchase without lines', async () => {
    currentUser = OWNER;

    await request(app.getHttpServer())
      .post('/purchases')
      .send({ supplierId: SUPPLIER_ID })
      .expect(400);

    expect(service.create).not.toHaveBeenCalled();
  });

  it('refuses a line with a quantity of zero', async () => {
    currentUser = OWNER;

    await request(app.getHttpServer())
      .post('/purchases')
      .send({
        lines: [{ ingredientId: INGREDIENT_ID, quantity: 0, unitPrice: 6.5 }],
      })
      .expect(400);

    expect(service.create).not.toHaveBeenCalled();
  });

  it('refuses a line of a negative price', async () => {
    currentUser = OWNER;

    await request(app.getHttpServer())
      .post('/purchases')
      .send({
        lines: [{ ingredientId: INGREDIENT_ID, quantity: 3, unitPrice: -1 }],
      })
      .expect(400);

    expect(service.create).not.toHaveBeenCalled();
  });

  it('refuses a line of an ingredient that does not exist', async () => {
    currentUser = OWNER;

    await request(app.getHttpServer())
      .post('/purchases')
      .send({
        lines: [{ ingredientId: 'not-an-uuid', quantity: 3, unitPrice: 1 }],
      })
      .expect(400);

    expect(service.create).not.toHaveBeenCalled();
  });
});
