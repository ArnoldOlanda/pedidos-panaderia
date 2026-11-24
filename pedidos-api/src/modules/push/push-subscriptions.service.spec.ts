import { ConflictException } from '@nestjs/common';
import { In, QueryFailedError } from 'typeorm';
import { PushSubscriptionsService } from './push-subscriptions.service';
jest.mock('@nestjs/typeorm', () => ({ InjectRepository: () => () => undefined, getRepositoryToken: () => 'PUSH_SUBSCRIPTIONS_REPO' }));
const DEVICE_A = 'device-a-uuid';
const DEVICE_B = 'device-b-uuid';
const EP = 'https://fcm.googleapis.com/fcm/send/abc';
const DTO = { endpoint: EP, keys: { p256dh: 'p', auth: 'a' }, deviceId: DEVICE_A };
const sub = (o = {}) => ({ id: 's', deviceId: DEVICE_A, endpoint: EP, p256dh: 'p', auth: 'a', userId: null, businessId: null, role: null, ...o });
const OWNER = { userId: 'user-1', businessId: 'business-1', role: 'OWNER' as const };
const EMPLOYEE = { userId: 'user-2', businessId: 'business-1', role: 'EMPLOYEE' as const };
const err23505 = () => new QueryFailedError('q', [], Object.assign(new Error('dup'), { code: '23505' }));
describe('PushSubscriptionsService', () => {
  let svc: PushSubscriptionsService;
  const repo = { findOne: jest.fn(), save: jest.fn(), create: jest.fn(), delete: jest.fn(), find: jest.fn() };
  beforeEach(() => {
    (Object.values(repo) as jest.Mock[]).forEach((m) => m.mockReset());
    svc = new PushSubscriptionsService(repo as any);
  });
  it('subscribe inserts when endpoint is new', async () => {
    repo.findOne.mockResolvedValue(null);
    repo.create.mockReturnValue(sub());
    repo.save.mockResolvedValue(sub());
    await svc.subscribe(DEVICE_A, DTO);
    expect(repo.create).toHaveBeenCalledWith({ deviceId: DEVICE_A, endpoint: EP, p256dh: 'p', auth: 'a', userId: null, businessId: null, role: null });
  });
  it('subscribe updates same-device row with new keys', async () => {
    repo.findOne.mockResolvedValue(sub({ p256dh: 'old', auth: 'old' }));
    repo.save.mockImplementation((s) => s);
    const r = await svc.subscribe(DEVICE_A, { ...DTO, keys: { p256dh: 'new', auth: 'new' } });
    expect(r.p256dh).toBe('new');
  });
  it('subscribe rebinds when endpoint exists for a different deviceId', async () => {
    const existing = sub({ deviceId: DEVICE_B, p256dh: 'old', auth: 'old' });
    repo.findOne.mockResolvedValue(existing);
    repo.save.mockImplementation((s) => s);
    const r = await svc.subscribe(DEVICE_A, DTO);
    expect(r.deviceId).toBe(DEVICE_A);
    expect(r.p256dh).toBe('p');
    expect(r.auth).toBe('a');
    expect(repo.save).toHaveBeenCalledTimes(1);
  });
  it('subscribe keeps the deviceId the same on rebind if a concurrent writer beat us', async () => {
    // The findOne() returned DEVICE_B as owner, but by the time save()
    // ran a parallel writer had already rebound the row to DEVICE_C.
    // The 23505 from save() must still surface as ConflictException so
    // the caller knows the rebind they requested did not happen.
    const existing = sub({ deviceId: DEVICE_B });
    repo.findOne.mockResolvedValue(existing);
    repo.save.mockRejectedValue(err23505());
    await expect(svc.subscribe(DEVICE_A, DTO)).rejects.toBeInstanceOf(ConflictException);
  });
  it.each(['insert', 'update'])('subscribe translates 23505 on %s path to ConflictException', async (p) => {
    if (p === 'insert') {
      repo.findOne.mockResolvedValue(null);
      repo.create.mockReturnValue(sub());
    } else {
      repo.findOne.mockResolvedValue(sub());
    }
    repo.save.mockRejectedValue(err23505());
    await expect(svc.subscribe(DEVICE_A, DTO)).rejects.toBeInstanceOf(ConflictException);
  });
  it('unsubscribe returns boolean from affected count', async () => {
    repo.delete.mockResolvedValueOnce({ affected: 1 });
    await expect(svc.unsubscribe(DEVICE_A, EP)).resolves.toBe(true);
    repo.delete.mockResolvedValueOnce({ affected: 0 });
    await expect(svc.unsubscribe(DEVICE_A, EP)).resolves.toBe(false);
  });
  it('listForDevice returns device rows newest first', async () => {
    repo.find.mockResolvedValue([sub()]);
    await svc.listForDevice(DEVICE_A);
    expect(repo.find).toHaveBeenCalledWith({ where: { deviceId: DEVICE_A }, order: { updatedAt: 'DESC' } });
  });

  describe('the owner of the subscription', () => {
    it('binds a new subscription to the account of the session', async () => {
      repo.findOne.mockResolvedValue(null);
      repo.create.mockReturnValue(sub());
      repo.save.mockResolvedValue(sub());

      await svc.subscribe(DEVICE_A, DTO, OWNER);

      expect(repo.create).toHaveBeenCalledWith({
        deviceId: DEVICE_A,
        endpoint: EP,
        p256dh: 'p',
        auth: 'a',
        userId: OWNER.userId,
        businessId: OWNER.businessId,
        role: OWNER.role,
      });
    });

    it('binds an existing row to the account of the session', async () => {
      repo.findOne.mockResolvedValue(sub());
      repo.save.mockImplementation((s) => s);

      const r = await svc.subscribe(DEVICE_A, DTO, EMPLOYEE);

      expect(r.userId).toBe(EMPLOYEE.userId);
      expect(r.businessId).toBe(EMPLOYEE.businessId);
      expect(r.role).toBe('EMPLOYEE');
    });

    it('replaces the binding of a previous session with the new one', async () => {
      const existing = sub({ userId: 'old-user', businessId: 'old-business', role: 'EMPLOYEE' });
      repo.findOne.mockResolvedValue(existing);
      repo.save.mockImplementation((s) => s);

      const r = await svc.subscribe(DEVICE_A, DTO, OWNER);

      expect(r.userId).toBe(OWNER.userId);
      expect(r.businessId).toBe(OWNER.businessId);
      expect(r.role).toBe('OWNER');
    });

    it('leaves the subscription anonymous when there is no session', async () => {
      repo.findOne.mockResolvedValue(null);
      repo.create.mockReturnValue(sub());
      repo.save.mockResolvedValue(sub());

      await svc.subscribe(DEVICE_A, DTO);

      expect(repo.create).toHaveBeenCalledWith({
        deviceId: DEVICE_A,
        endpoint: EP,
        p256dh: 'p',
        auth: 'a',
        userId: null,
        businessId: null,
        role: null,
      });
    });

    it('unbinds a row that was bound to somebody else when there is no session', async () => {
      // The same browser can stop being the device of the team (the session
      // is closed, the browser is shared): the subscription goes back to
      // being anonymous instead of keeping the binding of the past.
      const existing = sub({ userId: OWNER.userId, businessId: OWNER.businessId, role: OWNER.role });
      repo.findOne.mockResolvedValue(existing);
      repo.save.mockImplementation((s) => s);

      const r = await svc.subscribe(DEVICE_A, DTO);

      expect(r.userId).toBeNull();
      expect(r.businessId).toBeNull();
      expect(r.role).toBeNull();
    });

    it('rebinds the owner of a row that changes device', async () => {
      const existing = sub({ deviceId: DEVICE_B });
      repo.findOne.mockResolvedValue(existing);
      repo.save.mockImplementation((s) => s);

      const r = await svc.subscribe(DEVICE_A, DTO, OWNER);

      expect(r.deviceId).toBe(DEVICE_A);
      expect(r.userId).toBe(OWNER.userId);
      expect(r.role).toBe('OWNER');
    });
  });

  describe('listForBusiness', () => {
    it('asks for the subscriptions of the business and of the team only', async () => {
      repo.find.mockResolvedValue([]);

      await svc.listForBusiness('business-1');

      const where = repo.find.mock.calls[0][0].where;
      expect(where.businessId).toBe('business-1');
      // The buyer shares the business with the owner: the role is what
      // keeps the notice of the business away from the buyer.
      expect(where.role).toEqual(In(['OWNER', 'EMPLOYEE']));
    });

    it('returns the rows the database answers', async () => {
      const rows = [sub({ role: 'OWNER', businessId: 'business-1' })];
      repo.find.mockResolvedValue(rows);

      await expect(svc.listForBusiness('business-1')).resolves.toEqual(rows);
    });
  });
});