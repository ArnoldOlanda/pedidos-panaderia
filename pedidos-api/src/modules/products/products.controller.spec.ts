import { ValidationPipe } from '@nestjs/common';
import type { ExecutionContext, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The service
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'PRODUCTS_REPO',
}));

const PRODUCT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const RECIPE_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const BUSINESS_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

const BUYER = {
  id: 'buyer-1',
  role: 'BUYER' as const,
  businessId: BUSINESS_ID,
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

const CATALOG_PRODUCT = {
  id: PRODUCT_ID,
  name: 'Torta de chocolate',
  price: 35,
  soldOut: false,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const PANEL_PRODUCT = {
  id: PRODUCT_ID,
  name: 'Torta de chocolate',
  recipeId: RECIPE_ID,
  recipeName: 'Torta de chocolate 1kg',
  cost: 17.5,
  price: 35,
  profit: 17.5,
  margin: 100,
  visibility: 'VISIBLE',
  soldOut: false,
  createdById: 'owner-1',
  createdByName: 'Ana',
  createdAt: '2026-01-01T00:00:00.000Z',
};

/**
 * The routes of the catalog, on a real Nest application.
 *
 * The catalog is permanent: the public one is open to everybody and the
 * panel of the business is the work of its staff.
 */
describe('the routes of the catalog', () => {
  let app: INestApplication;
  // The session of the request: nobody by default (the public catalog),
  // and the staff when the route belongs to them.
  let currentUser:
    | typeof BUYER
    | typeof OWNER
    | typeof EMPLOYEE
    | null;

  const service = {
    listCatalog: jest.fn(),
    findOnePublic: jest.fn(),
    listPanel: jest.fn(),
    create: jest.fn(),
    updateListing: jest.fn(),
    setVisibility: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ProductsController],
      providers: [{ provide: ProductsService, useValue: service }],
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
    service.listCatalog.mockReset();
    service.findOnePublic.mockReset();
    service.listPanel.mockReset();
    service.create.mockReset();
    service.updateListing.mockReset();
    service.setVisibility.mockReset();
  });

  it('does not answer the stock control of the product any more: every product controls its stock', async () => {
    currentUser = OWNER;

    // The route is gone: there is no way to turn the stock control off, so
    // the switch that used to live here does not exist any more.
    await request(app.getHttpServer())
      .patch(`/products/${PRODUCT_ID}/stock`)
      .send({ stockTracked: false })
      .expect(404);
  });

  it('serves the public catalog without a session', async () => {
    service.listCatalog.mockResolvedValue([CATALOG_PRODUCT]);

    const response = await request(app.getHttpServer())
      .get('/products/catalog')
      .expect(200);

    expect(response.body).toEqual([CATALOG_PRODUCT]);
    expect(service.listCatalog).toHaveBeenCalled();
  });

  it('serves a product of the public catalog without a session', async () => {
    service.findOnePublic.mockResolvedValue(CATALOG_PRODUCT);

    const response = await request(app.getHttpServer())
      .get(`/products/${PRODUCT_ID}`)
      .expect(200);

    expect(service.findOnePublic).toHaveBeenCalledWith(PRODUCT_ID);
    expect(response.body).toEqual(CATALOG_PRODUCT);
  });

  it('keeps the catalog of the business away from the buyer', async () => {
    currentUser = BUYER;

    await request(app.getHttpServer()).get('/products').expect(403);
    expect(service.listPanel).not.toHaveBeenCalled();
  });

  it('serves the catalog of the business to the owner', async () => {
    currentUser = OWNER;
    service.listPanel.mockResolvedValue([PANEL_PRODUCT]);

    const response = await request(app.getHttpServer())
      .get('/products')
      .expect(200);

    expect(response.body).toEqual([PANEL_PRODUCT]);
    expect(service.listPanel).toHaveBeenCalled();
  });

  it('serves the catalog of the business to the employee', async () => {
    currentUser = EMPLOYEE;
    service.listPanel.mockResolvedValue([PANEL_PRODUCT]);

    await request(app.getHttpServer()).get('/products').expect(200);

    expect(service.listPanel).toHaveBeenCalled();
  });

  it('publishes a product without asking for a price', async () => {
    currentUser = OWNER;
    service.create.mockResolvedValue(PANEL_PRODUCT);

    const response = await request(app.getHttpServer())
      .post('/products')
      .send({ recipeId: RECIPE_ID, name: 'Torta de chocolate' })
      .expect(201);

    expect(service.create).toHaveBeenCalledWith(
      { recipeId: RECIPE_ID, name: 'Torta de chocolate' },
      OWNER.id,
    );
    expect(response.body).toEqual(PANEL_PRODUCT);
  });

  it('refuses a publication that carries a price: the price comes from the recipe', async () => {
    currentUser = OWNER;

    const response = await request(app.getHttpServer())
      .post('/products')
      .send({
        recipeId: RECIPE_ID,
        name: 'Torta de chocolate',
        price: 999,
      })
      .expect(400);

    expect(response.body.message).toEqual(
      expect.arrayContaining([expect.stringContaining('El precio')]),
    );
    expect(service.create).not.toHaveBeenCalled();
  });

  it('moves a product of the catalog to the exhausted state', async () => {
    currentUser = EMPLOYEE;
    service.setVisibility.mockResolvedValue({
      ...PANEL_PRODUCT,
      visibility: 'SOLD_OUT',
      soldOut: true,
    });

    const response = await request(app.getHttpServer())
      .patch(`/products/${PRODUCT_ID}/visibility`)
      .send({ visibility: 'SOLD_OUT' })
      .expect(200);

    expect(service.setVisibility).toHaveBeenCalledWith(PRODUCT_ID, {
      visibility: 'SOLD_OUT',
    });
    expect(response.body.visibility).toBe('SOLD_OUT');
  });

  it('refuses a visibility that does not exist', async () => {
    currentUser = OWNER;

    await request(app.getHttpServer())
      .patch(`/products/${PRODUCT_ID}/visibility`)
      .send({ visibility: 'GONE' })
      .expect(400);

    expect(service.setVisibility).not.toHaveBeenCalled();
  });

  it('keeps the visibility of the product away from the buyer', async () => {
    currentUser = BUYER;

    await request(app.getHttpServer())
      .patch(`/products/${PRODUCT_ID}/visibility`)
      .send({ visibility: 'HIDDEN' })
      .expect(403);

    expect(service.setVisibility).not.toHaveBeenCalled();
  });

  it('changes the listing of a product of the catalog', async () => {
    currentUser = EMPLOYEE;
    service.updateListing.mockResolvedValue({
      ...PANEL_PRODUCT,
      name: 'Torta de chocolate Trufa',
      imageUrl: '/photos/torta.webp',
      description: 'Torta de chocolate de tres capas.',
    });

    const response = await request(app.getHttpServer())
      .patch(`/products/${PRODUCT_ID}`)
      .send({
        name: 'Torta de chocolate Trufa',
        imageUrl: '/photos/torta.webp',
        description: 'Torta de chocolate de tres capas.',
      })
      .expect(200);

    expect(service.updateListing).toHaveBeenCalledWith(PRODUCT_ID, {
      name: 'Torta de chocolate Trufa',
      imageUrl: '/photos/torta.webp',
      description: 'Torta de chocolate de tres capas.',
    });
    expect(response.body.name).toBe('Torta de chocolate Trufa');
    expect(response.body.imageUrl).toBe('/photos/torta.webp');
  });

  it('refuses a photograph that is not an address', async () => {
    currentUser = OWNER;

    const response = await request(app.getHttpServer())
      .patch(`/products/${PRODUCT_ID}`)
      .send({ imageUrl: 'no es una dirección' })
      .expect(400);

    expect(response.body.message).toEqual(
      expect.arrayContaining([
        expect.stringContaining('La dirección de la foto'),
      ]),
    );
    expect(service.updateListing).not.toHaveBeenCalled();
  });

  it('keeps the listing of the product away from the buyer', async () => {
    currentUser = BUYER;

    await request(app.getHttpServer())
      .patch(`/products/${PRODUCT_ID}`)
      .send({ name: 'Otra cosa' })
      .expect(403);

    expect(service.updateListing).not.toHaveBeenCalled();
  });
});
