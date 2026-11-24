import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Ingredient } from '../ingredients/ingredient.entity';
import { IngredientPurchase } from '../inventory/ingredient-purchase.entity';
import { PurchaseOrder } from './purchase-order.entity';
import { PurchasesService } from './purchases.service';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The service
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'REPO',
}));

const INGREDIENT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_INGREDIENT_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const SUPPLIER_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const STAFF_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const ORDER_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const OTHER_ORDER_ID = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
const LINE_ID = '11111111-1111-4111-8111-111111111111';

const ingredientRow = (
  overrides: Partial<{
    id: string;
    name: string;
    purchasePrice: number;
    conversionFactor: number;
  }> = {},
) => ({
  id: INGREDIENT_ID,
  name: 'Harina',
  purchasePrice: 5,
  conversionFactor: 1000,
  ...overrides,
});

const supplierRow = (
  overrides: Partial<{ id: string; name: string }> = {},
) => ({
  id: SUPPLIER_ID,
  name: 'Panadería',
  phone: null,
  notes: null,
  createdAt: new Date('2026-11-01T00:00:00.000Z'),
  ...overrides,
});

const orderRow = (
  overrides: Partial<{
    id: string;
    purchasedAt: Date;
    supplierId: string | null;
    supplierName: string | null;
    notes: string | null;
    createdById: string;
    createdAt: Date;
  }> = {},
) => ({
  id: ORDER_ID,
  purchasedAt: new Date('2026-11-19T00:00:00.000Z'),
  supplierId: SUPPLIER_ID,
  supplierName: 'Panadería',
  notes: null,
  createdById: STAFF_ID,
  createdAt: new Date('2026-11-19T00:00:00.000Z'),
  ...overrides,
});

const lineRow = (
  overrides: Partial<{
    id: string;
    ingredientId: string;
    quantity: number;
    unitPrice: number;
    purchaseOrderId: string;
    ingredient: ReturnType<typeof ingredientRow>;
  }> = {},
) => ({
  id: LINE_ID,
  ingredientId: INGREDIENT_ID,
  quantity: 3000,
  unitPrice: 6.5 / 1000,
  purchaseOrderId: ORDER_ID,
  purchasedAt: new Date('2026-11-19T00:00:00.000Z'),
  supplier: 'Panadería',
  supplierId: SUPPLIER_ID,
  createdById: STAFF_ID,
  createdAt: new Date('2026-11-19T00:00:00.000Z'),
  ingredient: ingredientRow(),
  ...overrides,
});

describe('PurchasesService', () => {
  let svc: PurchasesService;

  const orders = { find: jest.fn(), findOne: jest.fn() };
  const purchases = { find: jest.fn() };
  const inventory = { repriceRecipesUsing: jest.fn() };
  const suppliersService = { findByName: jest.fn() };

  const manager = {
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn((_entity: unknown, row: unknown) => ({
      ...(row as object),
    })),
    save: jest.fn(),
  };

  const dataSource = {
    transaction: jest.fn(async (work: (m: unknown) => Promise<unknown>) =>
      work(manager),
    ),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    manager.find.mockImplementation(async (entity: { name: string }) => {
      if (entity.name === 'Ingredient') return [ingredientRow()];
      if (entity.name === 'Supplier') return [supplierRow()];
      return [];
    });
    manager.findOne.mockImplementation(async (entity: { name: string }) => {
      if (entity.name === 'User') {
        return { id: STAFF_ID, name: 'Ana' };
      }
      return null;
    });
    manager.save.mockImplementation(
      async (entity: { name: string }, payload: unknown) => {
        const rows = (Array.isArray(payload) ? payload : [payload]) as Record<
          string,
          unknown
        >[];
        const saved = rows.map((row, index) => ({
          ...row,
          id: row.id ?? `${entity.name}-${index}`,
          createdAt: row.createdAt ?? new Date('2026-11-19T12:00:00.000Z'),
        }));
        return Array.isArray(payload) ? saved : saved[0];
      },
    );

    orders.find.mockImplementation(async () => [
      { ...orderRow(), createdBy: { id: STAFF_ID, name: 'Ana' } },
    ]);
    orders.findOne.mockImplementation(async () => null);
    purchases.find.mockImplementation(async () => [lineRow()]);
    suppliersService.findByName.mockImplementation(async () => null);

    svc = new PurchasesService(
      orders as never,
      purchases as never,
      suppliersService as never,
      inventory as never,
      dataSource as never,
    );
  });

  describe('create', () => {
    it('writes the header and its lines in one transaction', async () => {
      await svc.create(
        {
          purchasedAt: new Date('2026-11-19T00:00:00.000Z'),
          supplierId: SUPPLIER_ID,
          lines: [{ ingredientId: INGREDIENT_ID, quantity: 3, unitPrice: 6.5 }],
        },
        STAFF_ID,
      );

      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
      expect(manager.save).toHaveBeenCalledWith(
        PurchaseOrder,
        expect.objectContaining({
          purchasedAt: new Date('2026-11-19T00:00:00.000Z'),
          supplierId: SUPPLIER_ID,
          supplierName: 'Panadería',
          createdById: STAFF_ID,
        }),
      );
    });

    it('writes every line in the usage unit of its ingredient', async () => {
      await svc.create(
        {
          lines: [{ ingredientId: INGREDIENT_ID, quantity: 3, unitPrice: 6.5 }],
        },
        STAFF_ID,
      );

      // 3 KG bought at S/ 6.50 the KG are 3000 g at 0.0065 the g.
      expect(manager.save).toHaveBeenCalledWith(IngredientPurchase, [
        expect.objectContaining({
          ingredientId: INGREDIENT_ID,
          quantity: 3000,
          unitPrice: 6.5 / 1000,
        }),
      ]);
    });

    it('writes the price that was paid and reprices the recipes that use the ingredient', async () => {
      await svc.create(
        {
          lines: [{ ingredientId: INGREDIENT_ID, quantity: 3, unitPrice: 6.5 }],
        },
        STAFF_ID,
      );

      expect(manager.save).toHaveBeenCalledWith(Ingredient, [
        expect.objectContaining({ id: INGREDIENT_ID, purchasePrice: 6.5 }),
      ]);
      expect(inventory.repriceRecipesUsing).toHaveBeenCalledWith(
        INGREDIENT_ID,
        manager,
      );
    });

    it('refuses a purchase that repeats an ingredient', async () => {
      await expect(
        svc.create(
          {
            lines: [
              { ingredientId: INGREDIENT_ID, quantity: 1, unitPrice: 1 },
              { ingredientId: INGREDIENT_ID, quantity: 2, unitPrice: 2 },
            ],
          },
          STAFF_ID,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(manager.save).not.toHaveBeenCalled();
    });

    it('refuses a purchase of an ingredient that does not exist', async () => {
      manager.find.mockImplementation(async (entity: { name: string }) => {
        if (entity.name === 'Ingredient') return [];
        if (entity.name === 'Supplier') return [supplierRow()];
        return [];
      });

      await expect(
        svc.create(
          {
            lines: [
              { ingredientId: OTHER_INGREDIENT_ID, quantity: 1, unitPrice: 1 },
            ],
          },
          STAFF_ID,
        ),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(manager.save).not.toHaveBeenCalled();
    });

    it('refuses a supplier that does not exist', async () => {
      manager.find.mockImplementation(async (entity: { name: string }) => {
        if (entity.name === 'Ingredient') return [ingredientRow()];
        if (entity.name === 'Supplier') return [];
        return [];
      });

      await expect(
        svc.create(
          {
            supplierId: SUPPLIER_ID,
            lines: [{ ingredientId: INGREDIENT_ID, quantity: 1, unitPrice: 1 }],
          },
          STAFF_ID,
        ),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(manager.save).not.toHaveBeenCalled();
    });
  });

  describe('registerPurchase', () => {
    it('creates the header of the purchase with a single line', async () => {
      await svc.registerPurchase(
        INGREDIENT_ID,
        { quantity: 3, unitPrice: 6.5 },
        STAFF_ID,
      );

      expect(manager.save).toHaveBeenCalledWith(
        PurchaseOrder,
        expect.objectContaining({ createdById: STAFF_ID }),
      );
      expect(manager.save).toHaveBeenCalledWith(IngredientPurchase, [
        expect.objectContaining({
          ingredientId: INGREDIENT_ID,
          quantity: 3000,
        }),
      ]);
    });

    it('answers with the line of the purchase', async () => {
      const view = await svc.registerPurchase(
        INGREDIENT_ID,
        { quantity: 3, unitPrice: 6.5 },
        STAFF_ID,
      );

      // The answer of the loose purchase is the line, in both units: it is
      // the body the dialog of the ingredient row already knows.
      expect(view).toEqual({
        id: expect.any(String),
        ingredientId: INGREDIENT_ID,
        ingredientName: 'Harina',
        quantity: 3000,
        unitPrice: 6.5 / 1000,
        purchaseQuantity: 3,
        purchaseUnitPrice: 6.5,
        purchasedAt: expect.any(Date),
        supplier: null,
        createdById: STAFF_ID,
        createdAt: expect.any(Date),
      });
    });
  });

  describe('list', () => {
    it('groups the lines under their header and derives the total from them', async () => {
      const view = await svc.list({});

      expect(view).toHaveLength(1);
      expect(view[0].id).toBe(ORDER_ID);
      expect(view[0].lines).toHaveLength(1);
      expect(view[0].lines[0].id).toBe(LINE_ID);
      expect(view[0].lines[0].purchaseQuantity).toBe(3);
      expect(view[0].lines[0].purchaseUnitPrice).toBe(6.5);
      // The total is derived from the lines: 3 KG at S/ 6.50.
      expect(view[0].total).toBeCloseTo(19.5, 6);
      expect(view[0].createdByName).toBe('Ana');
    });

    it('asks the database for the purchases of the filter', async () => {
      await svc.list({ supplierId: SUPPLIER_ID });

      expect(orders.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ supplierId: SUPPLIER_ID }),
        }),
      );
    });
  });

  describe('findOne', () => {
    it('answers with the purchase and its lines', async () => {
      orders.findOne.mockImplementation(async () => ({
        ...orderRow(),
        createdBy: { id: STAFF_ID, name: 'Ana' },
      }));

      const view = await svc.findOne(ORDER_ID);

      expect(view.id).toBe(ORDER_ID);
      expect(view.lines).toHaveLength(1);
      expect(view.total).toBeCloseTo(19.5, 6);
    });

    it('refuses a purchase that does not exist', async () => {
      orders.findOne.mockImplementation(async () => null);

      await expect(svc.findOne(OTHER_ORDER_ID)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});
