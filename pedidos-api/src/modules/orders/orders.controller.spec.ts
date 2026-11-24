import { ValidationPipe } from '@nestjs/common';
import type { ExecutionContext, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PushPresenceService } from '../push/push-presence.service';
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
const ORDER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const BUSINESS_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

const BUYER = {
  id: BUYER_ID,
  role: 'BUYER' as const,
  businessId: 'business-1',
  sid: 'session-1',
  tv: 1,
  emailVerified: true,
};

const OWNER = {
  id: 'owner-1',
  role: 'OWNER' as const,
  businessId: BUSINESS_ID,
  sid: 'session-2',
  tv: 1,
  emailVerified: true,
};

const EMPLOYEE = {
  id: 'employee-1',
  role: 'EMPLOYEE' as const,
  businessId: BUSINESS_ID,
  sid: 'session-3',
  tv: 1,
  emailVerified: true,
};

const ORDER = {
  id: ORDER_ID,
  businessId: BUSINESS_ID,
  buyerId: BUYER_ID,
  buyerName: 'Bruno',
  buyerPhone: '999888777',
  buyerAddress: 'Av. Siempre Viva 742',
  buyerNote: null,
  buyerDeviceId: null,
  status: 'PENDIENTE' as const,
  deliveryChannel: 'DELIVERY' as const,
  paymentMethod: 'CASH' as const,
  paymentStatus: 'PENDING' as const,
  paidAt: null,
  items: [
    {
      id: 'item-1',
      productId: PRODUCT_ID,
      productName: 'Torta de chocolate',
      quantity: 2,
      unitPrice: 35,
    },
  ],
  total: 70,
  createdAt: '2026-01-01T00:00:00.000Z',
};

/**
 * The light view of an order that the alert of a new order uses: it says
 * who bought and how much, and nothing else.
 */
const RECENT_ORDER = {
  id: ORDER_ID,
  buyerName: 'Bruno',
  buyerPhone: '999888777',
  total: 70,
  status: 'PENDIENTE',
  deliveryChannel: 'DELIVERY',
  paymentMethod: 'CASH',
  paymentStatus: 'PENDING',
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
  // The session of the request: the buyer by default, and the staff when
  // the route belongs to the staff of the business.
  let currentUser: typeof BUYER | typeof OWNER | typeof EMPLOYEE;

  const service = {
    create: jest.fn(),
    listMine: jest.fn(),
    listBusiness: jest.fn(),
    listRecentSince: jest.fn(),
    listByProduct: jest.fn(),
    updatePayment: jest.fn(),
    updateStatus: jest.fn(),
  };

  // Which devices are looking at the panel: the panel asks for the orders
  // every few seconds, and that is what says the device is there.
  const presence = { markSeen: jest.fn(), isPresent: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [OrdersController],
      providers: [
        { provide: OrdersService, useValue: service },
        { provide: PushPresenceService, useValue: presence },
      ],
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
    currentUser = BUYER;
    service.create.mockReset();
    service.listMine.mockReset();
    service.listBusiness.mockReset();
    service.listRecentSince.mockReset();
    service.listByProduct.mockReset();
    service.updatePayment.mockReset();
    service.updateStatus.mockReset();
    presence.markSeen.mockReset();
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
        items: [{ productId: PRODUCT_ID, quantity: 2 }],
        name: 'Bruno',
        phone: '999888777',
        address: 'Av. Siempre Viva 742',
      })
      .expect(201);

    expect(service.create).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [{ productId: PRODUCT_ID, quantity: 2 }],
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
      .send({ items: [{ productId: PRODUCT_ID, quantity: 2 }] })
      .expect(400);
    expect(service.create).not.toHaveBeenCalled();
  });

  it('refuses a cart that is not a list of products', async () => {
    // The shape of the cart is what the pipe checks: the rules of the cart
    // (empty, too many products, too many units) are checked by the service,
    // which answers with a clean sentence.
    const response = await request(app.getHttpServer())
      .post('/orders')
      .send({
        items: 'todo',
        name: 'Bruno',
        phone: '999888777',
        address: 'Av. Siempre Viva 742',
      })
      .expect(400);
    expect(JSON.stringify(response.body.message)).toContain(
      'El carrito debe ser una lista de productos',
    );
    expect(service.create).not.toHaveBeenCalled();
  });

  it('refuses a cart whose lines are not products, in Spanish', async () => {
    // Without this check the pipe answers with the message of
    // class-validator in English: the buyer reads Spanish.
    const response = await request(app.getHttpServer())
      .post('/orders')
      .send({
        items: ['hola'],
        name: 'Bruno',
        phone: '999888777',
        address: 'Av. Siempre Viva 742',
      })
      .expect(400);
    const messages = JSON.stringify(response.body.message);
    expect(messages).toContain(
      'Cada línea del carrito tiene que ser un producto',
    );
    expect(messages).not.toContain('must be either object or array');
    expect(service.create).not.toHaveBeenCalled();
  });

  it('refuses a line without a product', async () => {
    const response = await request(app.getHttpServer())
      .post('/orders')
      .send({
        items: [{ quantity: 1 }],
        name: 'Bruno',
        phone: '999888777',
        address: 'Av. Siempre Viva 742',
      })
      .expect(400);
    expect(JSON.stringify(response.body.message)).toContain(
      'El producto del carrito no es válido',
    );
    expect(service.create).not.toHaveBeenCalled();
  });

  it('refuses a line with a quantity that is not a positive number', async () => {
    const response = await request(app.getHttpServer())
      .post('/orders')
      .send({
        items: [{ productId: PRODUCT_ID, quantity: 0 }],
        name: 'Bruno',
        phone: '999888777',
        address: 'Av. Siempre Viva 742',
      })
      .expect(400);
    expect(JSON.stringify(response.body.message)).toContain(
      'La cantidad tiene que ser mayor que cero',
    );
    expect(service.create).not.toHaveBeenCalled();
  });

  it('creates the order with the channel and the payment method', async () => {    service.create.mockResolvedValue(ORDER);

    await request(app.getHttpServer())
      .post('/orders')
      .send({
        items: [{ productId: PRODUCT_ID, quantity: 2 }],
        name: 'Bruno',
        phone: '999888777',
        deliveryChannel: 'PICKUP',
        paymentMethod: 'YAPE',
      })
      .expect(201);

    expect(service.create).toHaveBeenCalledWith(
      expect.objectContaining({
        deliveryChannel: 'PICKUP',
        paymentMethod: 'YAPE',
      }),
      { id: BUYER_ID, emailVerified: true },
    );
  });

  it('refuses an order with a channel that does not exist', async () => {
    const response = await request(app.getHttpServer())
      .post('/orders')
      .send({
        items: [{ productId: PRODUCT_ID, quantity: 2 }],
        name: 'Bruno',
        phone: '999888777',
        address: 'Av. Siempre Viva 742',
        deliveryChannel: 'TELEPATHY',
      })
      .expect(400);
    expect(response.body.message).toContain(
      'El canal de entrega debe ser DELIVERY o PICKUP',
    );
    expect(service.create).not.toHaveBeenCalled();
  });

  it('refuses an order with a payment method that does not exist', async () => {
    await request(app.getHttpServer())
      .post('/orders')
      .send({
        items: [{ productId: PRODUCT_ID, quantity: 2 }],
        name: 'Bruno',
        phone: '999888777',
        address: 'Av. Siempre Viva 742',
        paymentMethod: 'CRYPTO',
      })
      .expect(400);
    expect(service.create).not.toHaveBeenCalled();
  });

  it('lists the board of the business with the filters of the request', async () => {
    currentUser = OWNER;
    service.listBusiness.mockResolvedValue([ORDER]);

    const response = await request(app.getHttpServer())
      .get('/orders/business')
      .query({
        status: 'LISTO',
        paymentStatus: 'PAID',
        deliveryChannel: 'PICKUP',
        from: '2026-01-01',
        to: '2026-01-31',
      })
      .expect(200);

    expect(service.listBusiness).toHaveBeenCalledWith(
      { id: OWNER.id, businessId: BUSINESS_ID },
      expect.objectContaining({
        status: 'LISTO',
        paymentStatus: 'PAID',
        deliveryChannel: 'PICKUP',
        from: '2026-01-01',
        to: '2026-01-31',
      }),
    );
    expect(response.body).toEqual([ORDER]);
  });

  it('lets the employee see the board of the business', async () => {
    currentUser = EMPLOYEE;
    service.listBusiness.mockResolvedValue([ORDER]);

    await request(app.getHttpServer()).get('/orders/business').expect(200);

    expect(service.listBusiness).toHaveBeenCalledWith(
      { id: EMPLOYEE.id, businessId: BUSINESS_ID },
      expect.anything(),
    );
  });

  it('keeps the board of the business away from the buyer', async () => {
    await request(app.getHttpServer()).get('/orders/business').expect(403);
    expect(service.listBusiness).not.toHaveBeenCalled();
  });

  it('lists the recent orders of the business', async () => {
    currentUser = OWNER;
    service.listRecentSince.mockResolvedValue([RECENT_ORDER]);

    const response = await request(app.getHttpServer())
      .get('/orders/business/recent')
      .query({ since: '2026-01-01T00:00:00.000Z' })
      .expect(200);

    expect(service.listRecentSince).toHaveBeenCalledWith(
      { id: OWNER.id, businessId: BUSINESS_ID },
      new Date('2026-01-01T00:00:00.000Z'),
    );
    expect(response.body).toEqual([RECENT_ORDER]);
  });

  it('lists the recent orders without a moment', async () => {
    currentUser = EMPLOYEE;
    service.listRecentSince.mockResolvedValue([]);

    await request(app.getHttpServer()).get('/orders/business/recent').expect(200);

    expect(service.listRecentSince).toHaveBeenCalledWith(
      { id: EMPLOYEE.id, businessId: BUSINESS_ID },
      undefined,
    );
  });

  it('refuses a moment that is not a date', async () => {
    currentUser = OWNER;

    const response = await request(app.getHttpServer())
      .get('/orders/business/recent')
      .query({ since: 'ayer' })
      .expect(400);

    expect(JSON.stringify(response.body.message)).toContain('ISO 8601');
    expect(service.listRecentSince).not.toHaveBeenCalled();
  });

  it('keeps the recent orders away from the buyer', async () => {
    await request(app.getHttpServer())
      .get('/orders/business/recent')
      .expect(403);
    expect(service.listRecentSince).not.toHaveBeenCalled();
  });

  it('marks the device that is looking at the panel as present', async () => {
    // The panel warns about the new order with a toast, a notification and
    // a sound. The push of the business skips the devices that are looking
    // at the panel, so the same order is not warned twice.
    currentUser = OWNER;
    service.listRecentSince.mockResolvedValue([]);

    await request(app.getHttpServer())
      .get('/orders/business/recent')
      .set('x-device-id', 'device-1')
      .expect(200);

    expect(presence.markSeen).toHaveBeenCalledWith('device-1', BUSINESS_ID);
  });

  it('does not mark any device when the request has no device', async () => {
    currentUser = OWNER;
    service.listRecentSince.mockResolvedValue([]);

    await request(app.getHttpServer())
      .get('/orders/business/recent')
      .expect(200);

    expect(presence.markSeen).not.toHaveBeenCalled();
  });

  it('confirms the payment of an order', async () => {
    currentUser = EMPLOYEE;
    service.updatePayment.mockResolvedValue({
      ...ORDER,
      paymentStatus: 'PAID',
      paidAt: '2026-01-02T00:00:00.000Z',
    });

    const response = await request(app.getHttpServer())
      .patch(`/orders/${ORDER_ID}/payment`)
      .send({ paymentStatus: 'PAID' })
      .expect(200);

    expect(service.updatePayment).toHaveBeenCalledWith(
      ORDER_ID,
      'PAID',
      { id: EMPLOYEE.id, businessId: BUSINESS_ID },
    );
    expect(response.body.paymentStatus).toBe('PAID');
  });

  it('refuses a payment status that does not exist', async () => {
    currentUser = EMPLOYEE;

    const response = await request(app.getHttpServer())
      .patch(`/orders/${ORDER_ID}/payment`)
      .send({ paymentStatus: 'CARD' })
      .expect(400);
    expect(response.body.message).toContain(
      'El estado del pago debe ser PENDING o PAID',
    );
    expect(service.updatePayment).not.toHaveBeenCalled();
  });

  it('keeps the payment of an order away from the buyer', async () => {
    await request(app.getHttpServer())
      .patch(`/orders/${ORDER_ID}/payment`)
      .send({ paymentStatus: 'PAID' })
      .expect(403);
    expect(service.updatePayment).not.toHaveBeenCalled();
  });
});
