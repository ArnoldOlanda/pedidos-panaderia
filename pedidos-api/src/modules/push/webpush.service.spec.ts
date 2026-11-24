import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import webpush = require('web-push');
import { validateEnv } from '../../config/validate-env';
import { PushPresenceService } from './push-presence.service';
import { PushSubscriptionsService } from './push-subscriptions.service';
import { WebpushService } from './webpush.service';
jest.mock('web-push', () => ({ setVapidDetails: jest.fn(), sendNotification: jest.fn() }));
jest.mock('@nestjs/typeorm', () => ({ InjectRepository: () => () => undefined, getRepositoryToken: () => 'PUSH_SUBSCRIPTIONS_REPO' }));
const DEVICE = 'device-uuid-1';
const OTHER_DEVICE = 'device-uuid-2';
const BUSINESS = 'business-1';
const EP = 'https://fcm.googleapis.com/fcm/send/one';
const sub = (o = {}) => ({ id: 's', deviceId: DEVICE, endpoint: EP, p256dh: 'p', auth: 'a', ...o });
describe('WebpushService', () => {
  let service: WebpushService;
  let subscriptions: { listForDevice: jest.Mock; listForBusiness: jest.Mock; unsubscribe: jest.Mock };
  // Which devices are looking at the panel: they already heard the notice
  // of the panel, so the push of the business skips them.
  let presence: { isPresent: jest.Mock; markSeen: jest.Mock };
  const send = webpush.sendNotification as jest.Mock;
  beforeEach(async () => {
    send.mockReset();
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
    subscriptions = { listForDevice: jest.fn(), listForBusiness: jest.fn(), unsubscribe: jest.fn() };
    presence = { isPresent: jest.fn().mockReturnValue(false), markSeen: jest.fn() };
    const mod = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          validate: validateEnv,
        }),
      ],
      providers: [
        WebpushService,
        { provide: PushSubscriptionsService, useValue: subscriptions },
        { provide: PushPresenceService, useValue: presence },
      ],
    }).compile();
    service = mod.get(WebpushService);
    service.onModuleInit();
  });
  it('sends one notification per subscription and counts deliveries', async () => {
    subscriptions.listForDevice.mockResolvedValue([sub({ endpoint: EP }), sub({ endpoint: 'two' })]);
    send.mockResolvedValue({});
    const out = await service.sendToDevice(DEVICE, { title: 't', body: 'b' });
    expect(send).toHaveBeenCalledTimes(2);
    expect(out).toEqual({ delivered: 2, removed: 0 });
  });
  it.each([404, 410])('removes stale subscription when webpush returns %i', async (code) => {
    subscriptions.listForDevice.mockResolvedValue([sub()]);
    send.mockRejectedValueOnce(Object.assign(new Error('gone'), { statusCode: code }));
    subscriptions.unsubscribe.mockResolvedValue(true);
    const out = await service.sendToDevice(DEVICE, { title: 't', body: 'b' });
    expect(subscriptions.unsubscribe).toHaveBeenCalledWith(DEVICE, EP);
    expect(out).toEqual({ delivered: 0, removed: 1 });
  });
  it('returns zero deliveries when the device has no live subscriptions', async () => {
    subscriptions.listForDevice.mockResolvedValue([]);
    const out = await service.sendToDevice(DEVICE, { title: 't', body: 'b', tag: 'order-x' }, { orderId: 'order-x' });
    expect(send).not.toHaveBeenCalled();
    expect(out).toEqual({ delivered: 0, removed: 0 });
  });
  it('tolerates non-stale errors and does not delete the subscription', async () => {
    subscriptions.listForDevice.mockResolvedValue([sub()]);
    send.mockRejectedValueOnce(Object.assign(new Error('server error'), { statusCode: 500 }));
    const out = await service.sendToDevice(DEVICE, { title: 't', body: 'b' });
    expect(subscriptions.unsubscribe).not.toHaveBeenCalled();
    expect(out).toEqual({ delivered: 0, removed: 0 });
  });

  describe('sendToBusiness', () => {
    it('sends the notice of the business to its devices', async () => {
      subscriptions.listForBusiness.mockResolvedValue([sub({ endpoint: EP })]);
      send.mockResolvedValue({});

      const out = await service.sendToBusiness(BUSINESS, { title: 't', body: 'b' });

      expect(subscriptions.listForBusiness).toHaveBeenCalledWith(BUSINESS);
      expect(send).toHaveBeenCalledTimes(1);
      expect(out).toEqual({ delivered: 1, removed: 0, skipped: 0 });
    });

    it('skips the devices that are looking at the panel', async () => {
      // The panel already warned about the order: the device that is looking
      // at it must not hear it twice.
      subscriptions.listForBusiness.mockResolvedValue([
        sub({ deviceId: DEVICE, endpoint: EP }),
        sub({ deviceId: OTHER_DEVICE, endpoint: 'two' }),
      ]);
      presence.isPresent.mockImplementation(
        (deviceId: string, businessId: string) =>
          deviceId === DEVICE && businessId === BUSINESS,
      );
      send.mockResolvedValue({});

      const out = await service.sendToBusiness(BUSINESS, { title: 't', body: 'b' });

      expect(send).toHaveBeenCalledTimes(1);
      expect(send.mock.calls[0][0].endpoint).toBe('two');
      expect(out).toEqual({ delivered: 1, removed: 0, skipped: 1 });
    });

    it('asks whether the device is present in that business', async () => {
      // The presence is scoped by business: the panel of another business
      // does not mute the push of this one.
      subscriptions.listForBusiness.mockResolvedValue([sub()]);
      presence.isPresent.mockReturnValue(false);
      send.mockResolvedValue({});

      await service.sendToBusiness(BUSINESS, { title: 't', body: 'b' });

      expect(presence.isPresent).toHaveBeenCalledWith(DEVICE, BUSINESS);
    });

    it('removes a dead endpoint of the business', async () => {
      subscriptions.listForBusiness.mockResolvedValue([sub()]);
      send.mockRejectedValueOnce(Object.assign(new Error('gone'), { statusCode: 410 }));
      subscriptions.unsubscribe.mockResolvedValue(true);

      const out = await service.sendToBusiness(BUSINESS, { title: 't', body: 'b' });

      expect(subscriptions.unsubscribe).toHaveBeenCalledWith(DEVICE, EP);
      expect(out).toEqual({ delivered: 0, removed: 1, skipped: 0 });
    });

    it('does not throw when one endpoint of the business fails', async () => {
      subscriptions.listForBusiness.mockResolvedValue([
        sub({ endpoint: EP }),
        sub({ deviceId: OTHER_DEVICE, endpoint: 'two' }),
      ]);
      send.mockRejectedValueOnce(new Error('network is down'));

      const out = await service.sendToBusiness(BUSINESS, { title: 't', body: 'b' });

      expect(out).toEqual({ delivered: 1, removed: 0, skipped: 0 });
    });

    it('does not send anything when the business has no subscriptions', async () => {
      subscriptions.listForBusiness.mockResolvedValue([]);

      const out = await service.sendToBusiness(BUSINESS, { title: 't', body: 'b' });

      expect(send).not.toHaveBeenCalled();
      expect(out).toEqual({ delivered: 0, removed: 0, skipped: 0 });
    });
  });
});