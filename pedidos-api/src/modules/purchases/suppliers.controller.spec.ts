import { NotFoundException, ValidationPipe } from '@nestjs/common';
import type { ExecutionContext, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { SuppliersController } from './suppliers.controller';
import { SuppliersService } from './suppliers.service';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The service
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'REPO',
}));

const SUPPLIER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const BUYER = {
  id: 'buyer-1',
  role: 'BUYER' as const,
  businessId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  sid: 'session-1',
  tv: 1,
  emailVerified: true,
};

const OWNER = {
  id: 'owner-1',
  role: 'OWNER' as const,
  businessId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  sid: 'session-2',
  tv: 1,
  emailVerified: true,
};

const SUPPLIER_VIEW = {
  id: SUPPLIER_ID,
  name: 'Panadería',
  phone: '999',
  notes: 'Los lunes',
  purchasesCount: 3,
  lastPurchaseAt: '2026-11-19T00:00:00.000Z',
  totalSpent: 58.5,
  createdAt: '2026-11-01T00:00:00.000Z',
};

/**
 * The routes of the catalog of the suppliers.
 *
 * The catalog belongs to the business, and it is written by the team: the
 * buyer stays out of it.
 */
describe('the routes of the suppliers', () => {
  let app: INestApplication;
  let currentUser: typeof BUYER | typeof OWNER | null;

  const service = {
    list: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [SuppliersController],
      providers: [{ provide: SuppliersService, useValue: service }],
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
    service.list.mockReset();
    service.create.mockReset();
    service.update.mockReset();
    service.remove.mockReset();
  });

  it('serves the catalog of the suppliers', async () => {
    currentUser = OWNER;
    service.list.mockResolvedValue([SUPPLIER_VIEW]);

    const response = await request(app.getHttpServer())
      .get('/suppliers')
      .expect(200);

    expect(response.body).toEqual([SUPPLIER_VIEW]);
  });

  it('keeps the catalog away from the buyer', async () => {
    currentUser = BUYER;

    await request(app.getHttpServer()).get('/suppliers').expect(403);
    expect(service.list).not.toHaveBeenCalled();
  });

  it('registers a supplier', async () => {
    currentUser = OWNER;
    service.create.mockResolvedValue(SUPPLIER_VIEW);

    const response = await request(app.getHttpServer())
      .post('/suppliers')
      .send({ name: 'Panadería', phone: '999', notes: 'Los lunes' })
      .expect(201);

    expect(response.body).toEqual(SUPPLIER_VIEW);
    expect(service.create).toHaveBeenCalledWith({
      name: 'Panadería',
      phone: '999',
      notes: 'Los lunes',
    });
  });

  it('refuses a supplier without a name', async () => {
    currentUser = OWNER;

    await request(app.getHttpServer())
      .post('/suppliers')
      .send({ phone: '999' })
      .expect(400);

    expect(service.create).not.toHaveBeenCalled();
  });

  it('changes a supplier', async () => {
    currentUser = OWNER;
    service.update.mockResolvedValue(SUPPLIER_VIEW);

    const response = await request(app.getHttpServer())
      .patch(`/suppliers/${SUPPLIER_ID}`)
      .send({ name: 'Panadería Central' })
      .expect(200);

    expect(response.body).toEqual(SUPPLIER_VIEW);
    expect(service.update).toHaveBeenCalledWith(SUPPLIER_ID, {
      name: 'Panadería Central',
    });
  });

  it('removes a supplier', async () => {
    currentUser = OWNER;
    service.remove.mockResolvedValue(undefined);

    await request(app.getHttpServer())
      .delete(`/suppliers/${SUPPLIER_ID}`)
      .expect(204);

    expect(service.remove).toHaveBeenCalledWith(SUPPLIER_ID);
  });

  it('answers 404 when the supplier does not exist', async () => {
    currentUser = OWNER;
    service.remove.mockRejectedValue(
      new NotFoundException('El proveedor no existe'),
    );

    await request(app.getHttpServer())
      .delete(`/suppliers/${SUPPLIER_ID}`)
      .expect(404);
  });
});
