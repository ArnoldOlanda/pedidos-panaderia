import { ConflictException, NotFoundException } from '@nestjs/common';
import { SuppliersService } from './suppliers.service';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The service
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'REPO',
}));

const SUPPLIER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORDER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const LINE_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

const supplierRow = (
  overrides: Partial<{ id: string; name: string }> = {},
) => ({
  id: SUPPLIER_ID,
  name: 'Panadería',
  phone: null,
  notes: null,
  createdAt: new Date('2026-11-01T00:00:00.000Z'),
  updatedAt: new Date('2026-11-01T00:00:00.000Z'),
  ...overrides,
});

const orderRow = (
  overrides: Partial<{
    id: string;
    supplierId: string | null;
    purchasedAt: Date;
  }> = {},
) => ({
  id: ORDER_ID,
  purchasedAt: new Date('2026-11-19T00:00:00.000Z'),
  supplierId: SUPPLIER_ID,
  ...overrides,
});

const lineRow = (
  overrides: Partial<{
    id: string;
    purchaseOrderId: string;
    quantity: number;
    unitPrice: number;
  }> = {},
) => ({
  id: LINE_ID,
  ingredientId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  quantity: 3000,
  unitPrice: 6.5 / 1000,
  purchaseOrderId: ORDER_ID,
  ingredient: { conversionFactor: 1000, name: 'Harina' },
  ...overrides,
});

describe('SuppliersService', () => {
  let svc: SuppliersService;

  const suppliers = {
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
    createQueryBuilder: jest.fn(),
  };
  const orders = { find: jest.fn(), count: jest.fn() };
  const purchases = { find: jest.fn() };

  const queryBuilder = {
    where: jest.fn(),
    andWhere: jest.fn(),
    getOne: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    queryBuilder.where.mockReturnValue(queryBuilder);
    queryBuilder.andWhere.mockReturnValue(queryBuilder);
    queryBuilder.getOne.mockImplementation(async () => null);
    suppliers.createQueryBuilder.mockReturnValue(queryBuilder);

    suppliers.find.mockImplementation(async () => [supplierRow()]);
    suppliers.findOne.mockImplementation(async () => supplierRow());
    suppliers.create.mockImplementation((row: unknown) => ({
      ...(row as object),
      id: SUPPLIER_ID,
      createdAt: new Date('2026-11-01T00:00:00.000Z'),
    }));
    suppliers.save.mockImplementation(async (row: unknown) => row);
    suppliers.delete.mockImplementation(async () => ({ affected: 1 }));

    orders.find.mockImplementation(async () => [orderRow()]);
    orders.count.mockImplementation(async () => 1);
    purchases.find.mockImplementation(async () => [lineRow()]);

    svc = new SuppliersService(
      suppliers as never,
      orders as never,
      purchases as never,
    );
  });

  describe('list', () => {
    it('says how many purchases the supplier has, when was the last one and how much was spent', async () => {
      const views = await svc.list();

      expect(views).toHaveLength(1);
      expect(views[0].name).toBe('Panadería');
      expect(views[0].purchasesCount).toBe(1);
      expect(views[0].lastPurchaseAt).toBe('2026-11-19T00:00:00.000Z');
      expect(views[0].totalSpent).toBeCloseTo(19.5, 6);
    });
  });

  describe('create', () => {
    it('refuses a name that is already taken, without case mattering', async () => {
      queryBuilder.getOne.mockImplementation(async () =>
        supplierRow({ name: 'panadería' }),
      );

      await expect(svc.create({ name: 'Panadería' })).rejects.toBeInstanceOf(
        ConflictException,
      );

      expect(suppliers.save).not.toHaveBeenCalled();
    });

    it('registers the supplier and answers with it', async () => {
      // A supplier that was just registered has no purchases yet.
      orders.find.mockImplementation(async () => []);

      const view = await svc.create({
        name: 'Panadería',
        phone: '999',
        notes: 'Los lunes',
      });

      expect(suppliers.save).toHaveBeenCalled();
      expect(view.name).toBe('Panadería');
      expect(view.purchasesCount).toBe(0);
    });
  });

  describe('update', () => {
    it('refuses a name that is already taken by another supplier', async () => {
      queryBuilder.getOne.mockImplementation(async () =>
        supplierRow({ id: 'other', name: 'panadería' }),
      );

      await expect(
        svc.update(SUPPLIER_ID, { name: 'Panadería' }),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(suppliers.save).not.toHaveBeenCalled();
    });

    it('changes the supplier that was asked for', async () => {
      suppliers.findOne.mockImplementation(async () =>
        supplierRow({ name: 'Panadería Vieja' }),
      );

      const view = await svc.update(SUPPLIER_ID, { name: 'Panadería' });

      expect(suppliers.save).toHaveBeenCalledWith(
        expect.objectContaining({ id: SUPPLIER_ID, name: 'Panadería' }),
      );
      expect(view.name).toBe('Panadería');
    });
  });

  describe('remove', () => {
    it('refuses to remove a supplier that has purchases registered', async () => {
      await expect(svc.remove(SUPPLIER_ID)).rejects.toBeInstanceOf(
        ConflictException,
      );

      expect(suppliers.delete).not.toHaveBeenCalled();
    });

    it('refuses to remove a supplier that does not exist', async () => {
      suppliers.findOne.mockImplementation(async () => null);

      await expect(svc.remove(SUPPLIER_ID)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('removes a supplier without purchases', async () => {
      orders.count.mockImplementation(async () => 0);

      await svc.remove(SUPPLIER_ID);

      expect(suppliers.delete).toHaveBeenCalledWith({ id: SUPPLIER_ID });
    });
  });
});
