import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { ExecutionContext } from '@nestjs/common';
import * as request from 'supertest';
import { validateEnv } from '../../config/validate-env';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { PushSubscriptionsService } from './push-subscriptions.service';
import { PushController } from './push.controller';
jest.mock('@nestjs/typeorm', () => ({ InjectRepository: () => () => undefined, getRepositoryToken: () => 'PUSH_SUBSCRIPTIONS_REPO' }));
const DEVICE = 'device-uuid-1';
const EP = 'https://fcm.googleapis.com/fcm/send/abc';
const BODY = { endpoint: EP, keys: { p256dh: 'p', auth: 'a' }, deviceId: DEVICE };
const OWNER = {
  id: 'user-1',
  role: 'OWNER' as const,
  businessId: 'business-1',
  sid: 'session-1',
  tv: 1,
  emailVerified: true,
};
describe('PushController', () => {
  let app: any;
  const subs = { subscribe: jest.fn(), unsubscribe: jest.fn(), listForDevice: jest.fn() };
  // The session of the request: nobody by default, so the route is the one
  // of a visitor without a session.
  let currentUser: typeof OWNER | undefined;
  beforeEach(async () => {
    process.env.DB_HOST = 'localhost';
    process.env.DB_PORT = '5432';
    process.env.DB_DATABASE = 'test';
    process.env.DB_USERNAME = 'test';
    process.env.DB_PASSWORD = 'test';
    process.env.JWT_SECRET = 'abcdefghijklmnop';
    process.env.VAPID_SUBJECT = 'mailto:test@example.com';
    process.env.VAPID_PUBLIC_KEY = 'BPubxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx';
    process.env.VAPID_PRIVATE_KEY = 'privxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx';
    process.env.WEB_ORIGIN = 'http://localhost:5173';
    [subs.subscribe, subs.unsubscribe, subs.listForDevice].forEach((m) => m.mockReset());
    currentUser = undefined;
    const mod = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          validate: validateEnv,
        }),
      ],
      controllers: [PushController],
      providers: [{ provide: PushSubscriptionsService, useValue: subs }],
    })
      .overrideGuard(OptionalJwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          context.switchToHttp().getRequest().user = currentUser;
          return true;
        },
      })
      .compile();
    app = mod.createNestApplication({ logger: false });
    app.setGlobalPrefix('api');
    await app.init();
  });
  afterEach(async () => { await app.close(); });
  it('returns 400 without device id in body and 201 on happy path for POST /subscribe', async () => {
    const r400 = await request(app.getHttpServer())
      .post('/api/push/subscribe')
      .send({ endpoint: EP, keys: { p256dh: 'p', auth: 'a' } });
    expect(r400.status).toBe(400);
    expect(subs.subscribe).not.toHaveBeenCalled();
    subs.subscribe.mockResolvedValue({ id: 'sub-1', endpoint: EP });
    const r201 = await request(app.getHttpServer())
      .post('/api/push/subscribe')
      .set('x-device-id', DEVICE)
      .send(BODY);
    expect(r201.status).toBe(201);
    expect(r201.body).toEqual({ id: 'sub-1', endpoint: EP });
    expect(subs.subscribe).toHaveBeenCalledWith(DEVICE, BODY, undefined);
  });
  it('keeps the subscription anonymous when the visitor has no session', async () => {
    subs.subscribe.mockResolvedValue({ id: 'sub-1', endpoint: EP });

    const r = await request(app.getHttpServer())
      .post('/api/push/subscribe')
      .send(BODY);

    expect(r.status).toBe(201);
    expect(subs.subscribe).toHaveBeenCalledWith(DEVICE, BODY, undefined);
  });
  it('binds the subscription to the account of the session', async () => {
    currentUser = OWNER;
    subs.subscribe.mockResolvedValue({ id: 'sub-1', endpoint: EP });

    const r = await request(app.getHttpServer())
      .post('/api/push/subscribe')
      .send(BODY);

    expect(r.status).toBe(201);
    expect(subs.subscribe).toHaveBeenCalledWith(DEVICE, BODY, {
      userId: OWNER.id,
      businessId: OWNER.businessId,
      role: OWNER.role,
    });
  });
  it('reads endpoint from query on DELETE /unsubscribe', async () => {
    subs.unsubscribe.mockResolvedValue(true);
    const r = await request(app.getHttpServer())
      .delete('/api/push/unsubscribe')
      .set('x-device-id', DEVICE)
      .query({ endpoint: EP });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ removed: true });
    expect(subs.unsubscribe).toHaveBeenCalledWith(DEVICE, EP);
  });
  it('returns 400 on DELETE /unsubscribe without device id', async () => {
    const r = await request(app.getHttpServer())
      .delete('/api/push/unsubscribe')
      .query({ endpoint: EP });
    expect(r.status).toBe(400);
    expect(subs.unsubscribe).not.toHaveBeenCalled();
  });
  it('returns only device subscriptions on GET /mine', async () => {
    const rows = [{ id: 'sub-2' }, { id: 'sub-1' }];
    subs.listForDevice.mockResolvedValue(rows);
    const r = await request(app.getHttpServer())
      .get('/api/push/mine')
      .set('x-device-id', DEVICE);
    expect(r.status).toBe(200);
    expect(r.body).toEqual(rows);
    expect(subs.listForDevice).toHaveBeenCalledWith(DEVICE);
  });
  it('returns the role and the business of each subscription on GET /mine', async () => {
    const rows = [
      { id: 'sub-2', role: 'OWNER', businessId: 'business-1' },
      { id: 'sub-1', role: null, businessId: null },
    ];
    subs.listForDevice.mockResolvedValue(rows);
    const r = await request(app.getHttpServer())
      .get('/api/push/mine')
      .set('x-device-id', DEVICE);
    expect(r.status).toBe(200);
    expect(r.body).toEqual(rows);
  });
  it('does not return the account of the subscription on GET /mine', async () => {
    // The route answers to anybody that knows a device id: the account of
    // the subscription is not something the device needs to know.
    const rows = [
      {
        id: 'sub-2',
        deviceId: DEVICE,
        endpoint: EP,
        p256dh: 'p',
        auth: 'a',
        userId: 'user-1',
        role: 'OWNER',
        businessId: 'business-1',
      },
    ];
    subs.listForDevice.mockResolvedValue(rows);

    const r = await request(app.getHttpServer())
      .get('/api/push/mine')
      .set('x-device-id', DEVICE);

    expect(r.status).toBe(200);
    expect(r.body[0].userId).toBeUndefined();
    expect(r.body).not.toHaveProperty('0.userId');
    // The role and the business stay: the web needs them to know whether
    // the device is bound to the team of the business.
    expect(r.body[0].role).toBe('OWNER');
    expect(r.body[0].businessId).toBe('business-1');
  });

  it('returns 400 on GET /mine without device id', async () => {
    const r = await request(app.getHttpServer()).get('/api/push/mine');
    expect(r.status).toBe(400);
    expect(subs.listForDevice).not.toHaveBeenCalled();
  });
});

/**
 * The gate that lets a visitor without a session through.
 *
 * The route of the subscription accepts both: a visitor without a session
 * subscribes too, and then the subscription is anonymous.
 */
describe('OptionalJwtAuthGuard', () => {
  const context = {
    switchToHttp: () => ({
      getResponse: () => ({ clearCookie: jest.fn() }),
    }),
  } as unknown as ExecutionContext;

  it('lets a request without a session through', () => {
    const guard = new OptionalJwtAuthGuard(new ConfigService({}));

    expect(guard.handleRequest(null, undefined, undefined, context)).toBeUndefined();
  });

  it('lets a request with an invalid or expired token through', () => {
    const guard = new OptionalJwtAuthGuard(new ConfigService({}));

    expect(
      guard.handleRequest(new Error('invalid token'), undefined, undefined, context),
    ).toBeUndefined();
  });

  it('keeps the account of a request with a session', () => {
    const guard = new OptionalJwtAuthGuard(new ConfigService({}));

    expect(guard.handleRequest(null, OWNER, undefined, context)).toBe(OWNER);
  });
});
