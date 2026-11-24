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
const BUSINESS = 'business-1';
const OTHER_BUSINESS = 'business-2';
/** An account of the users table: the truth about a person. */
const account = (o: Record<string, unknown> = {}) => ({
  id: 'user-1',
  businessId: BUSINESS,
  role: 'OWNER',
  isActive: true,
  ...o,
});
const err23505 = () => new QueryFailedError('q', [], Object.assign(new Error('dup'), { code: '23505' }));
describe('PushSubscriptionsService', () => {
  let svc: PushSubscriptionsService;
  const repo = { findOne: jest.fn(), save: jest.fn(), create: jest.fn(), delete: jest.fn(), find: jest.fn() };
  // The accounts: the notice of the business asks who is really in the
  // team today, and that truth lives in the users table.
  const users = { find: jest.fn() };
  beforeEach(() => {
    (Object.values(repo) as jest.Mock[]).forEach((m) => m.mockReset());
    users.find.mockReset();
    svc = new PushSubscriptionsService(repo as any, users as any);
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
    it('asks for the subscriptions of the business without trusting the role of the row', async () => {
      repo.find.mockResolvedValue([]);

      await svc.listForBusiness(BUSINESS);

      const where = repo.find.mock.calls[0][0].where;
      expect(where.businessId).toBe(BUSINESS);
      // The role of the row is the snapshot of the day of the subscription:
      // it is not trusted, so it is not part of the question. The role of
      // the account decides, and it is read from the users table.
      expect(where.role).toBeUndefined();
    });

    it('asks for the accounts of the rows with the In operator', async () => {
      repo.find.mockResolvedValue([sub({ userId: 'user-1' })]);
      users.find.mockResolvedValue([]);

      await svc.listForBusiness(BUSINESS);

      expect(users.find).toHaveBeenCalledWith({ where: { id: In(['user-1']) } });
    });

    it('returns the rows of the active staff of the business', async () => {
      const rows = [
        sub({ id: 'sub-owner', userId: 'user-1', businessId: BUSINESS, role: 'OWNER' }),
        sub({ id: 'sub-employee', userId: 'user-2', businessId: BUSINESS, role: 'EMPLOYEE' }),
      ];
      repo.find.mockResolvedValue(rows);
      users.find.mockResolvedValue([
        account({ id: 'user-1', role: 'OWNER' }),
        account({ id: 'user-2', role: 'EMPLOYEE' }),
      ]);

      await expect(svc.listForBusiness(BUSINESS)).resolves.toEqual(rows);
    });

    it('does not return the row of a deactivated account', async () => {
      // The owner deactivated the employee: the row is still there, but
      // the account is not active anymore, so it must not hear anything.
      const row = sub({ id: 'sub-gone', userId: 'user-1', businessId: BUSINESS, role: 'EMPLOYEE' });
      repo.find.mockResolvedValue([row]);
      users.find.mockResolvedValue([account({ id: 'user-1', isActive: false })]);

      await expect(svc.listForBusiness(BUSINESS)).resolves.toEqual([]);
    });

    it('does not return the row of a buyer', async () => {
      // The row says EMPLOYEE, but the account says BUYER: the truth is
      // the account, so the row does not belong to the team.
      const row = sub({ id: 'sub-buyer', userId: 'user-1', businessId: BUSINESS, role: 'EMPLOYEE' });
      repo.find.mockResolvedValue([row]);
      users.find.mockResolvedValue([account({ id: 'user-1', role: 'BUYER' })]);

      await expect(svc.listForBusiness(BUSINESS)).resolves.toEqual([]);
    });

    it('does not return the row of an account of another business', async () => {
      const row = sub({ id: 'sub-moved', userId: 'user-1', businessId: BUSINESS, role: 'OWNER' });
      repo.find.mockResolvedValue([row]);
      users.find.mockResolvedValue([
        account({ id: 'user-1', businessId: OTHER_BUSINESS }),
      ]);

      await expect(svc.listForBusiness(BUSINESS)).resolves.toEqual([]);
    });

    it('does not return the anonymous row', async () => {
      // A visitor without a session has no account: the row belongs to the
      // device and to nobody else, so it hears nothing of the business.
      const row = sub({ id: 'sub-anonymous', userId: null, businessId: BUSINESS, role: null });
      repo.find.mockResolvedValue([row]);

      await expect(svc.listForBusiness(BUSINESS)).resolves.toEqual([]);
      expect(users.find).not.toHaveBeenCalled();
    });

    it('does not return the row of an account that is gone', async () => {
      const row = sub({ id: 'sub-orphan', userId: 'user-1', businessId: BUSINESS, role: 'OWNER' });
      repo.find.mockResolvedValue([row]);
      users.find.mockResolvedValue([]);

      await expect(svc.listForBusiness(BUSINESS)).resolves.toEqual([]);
    });
  });
});