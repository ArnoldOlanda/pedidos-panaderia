import { ValidationPipe } from '@nestjs/common';
import type { ExecutionContext, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The service
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'ORDERS_REPO',
}));

const BUYER_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const PRODUCT_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const BUYER = {
  id: BUYER_ID,
  role: 'BUYER' as const,
  businessId: 'business-1',
  sid: 'session-1',
  tv: 1,
  emailVerified: true,
};

const ORDER = {
  id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  productId: PRODUCT_ID,
  buyerId: BUYER_ID,
  buyerName: 'Bruno',
  buyerPhone: '999888777',
  buyerAddress: 'Av. Siempre Viva 742',
  buyerNote: null,
  buyerDeviceId: null,
  quantity: 2,
  status: 'PENDIENTE' as const,
  createdAt: '2026-01-01T00:00:00.000Z',
};

/**
 * The routes of the orders, on a real Nest application.
 *
 * The lookup by DNI is gone, and the only way to see an order is the session
 * of its buyer: that is a property of the routing, so it is checked on the
 * router itself and not on the service.
 */
describe('the routes of the orders', () => {
  let app: INestApplication;

  const service = {
    create: jest.fn(),
    listMine: jest.fn(),
    listByProduct: jest.fn(),
    updateStatus: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [OrdersController],
      providers: [{ provide: OrdersService, useValue: service }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          context.switchToHttp().getRequest().user = BUYER;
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
    service.create.mockReset();
    service.listMine.mockReset();
  });

  it('does not answer the lookup of orders by DNI anymore', async () => {
    await request(app.getHttpServer()).get('/orders?dni=12345678').expect(404);
    expect(service.listMine).not.toHaveBeenCalled();
  });

  it('lists the orders of the buyer of the session', async () => {
    service.listMine.mockResolvedValue([ORDER]);

    const response = await request(app.getHttpServer())
      .get('/orders/mine')
      .expect(200);

    expect(service.listMine).toHaveBeenCalledWith(BUYER_ID);
    expect(response.body).toEqual([ORDER]);
  });

  it('creates the order with the buyer of the session', async () => {
    service.create.mockResolvedValue(ORDER);

    const response = await request(app.getHttpServer())
      .post('/orders')
      .send({
        productId: PRODUCT_ID,
        quantity: 2,
        name: 'Bruno',
        phone: '999888777',
        address: 'Av. Siempre Viva 742',
      })
      .expect(201);

    expect(service.create).toHaveBeenCalledWith(
      expect.objectContaining({
        productId: PRODUCT_ID,
        quantity: 2,
        name: 'Bruno',
        phone: '999888777',
        address: 'Av. Siempre Viva 742',
      }),
      { id: BUYER_ID, emailVerified: true },
    );
    expect(response.body).toEqual(ORDER);
  });

  it('refuses an order without the data of the buyer', async () => {
    await request(app.getHttpServer())
      .post('/orders')
      .send({ productId: PRODUCT_ID, quantity: 2 })
      .expect(400);
    expect(service.create).not.toHaveBeenCalled();
  });
});
