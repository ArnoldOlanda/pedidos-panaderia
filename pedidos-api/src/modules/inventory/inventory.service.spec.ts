import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Ingredient } from '../ingredients/ingredient.entity';
import { Product } from '../products/product.entity';
import { Recipe } from '../recipes/recipe.entity';
import { RecipeIngredient } from '../recipes/recipe-ingredient.entity';
import { InventoryService } from './inventory.service';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The service
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'REPO',
}));

const INGREDIENT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_INGREDIENT_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const RECIPE_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const PRODUCT_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const BATCH_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

const ingredientRow = (
  overrides: Partial<{
    id: string;
    name: string;
    purchasePrice: number;
    conversionFactor: number;
    minStock: number;
    usageUnit: string;
    purchaseUnit: string;
  }> = {},
) => ({
  id: INGREDIENT_ID,
  name: 'Harina',
  // The price that was paid the last time: the chain of the recipes starts
  // from it.
  purchasePrice: 6.5,
  conversionFactor: 1000,
  minStock: 0,
  usageUnit: 'G',
  purchaseUnit: 'KG',
  ...overrides,
});

const purchaseRow = (
  overrides: Partial<{
    id: string;
    ingredientId: string;
    quantity: number;
    unitPrice: number;
    remainingQuantity: number;
    purchasedAt: Date;
    supplier: string | null;
  }> = {},
) => ({
  id: '11111111-1111-4111-8111-111111111111',
  ingredientId: INGREDIENT_ID,
  quantity: 3000,
  unitPrice: 0.005,
  // The lot is whole: it is what enters the store.
  remainingQuantity: 3000,
  purchasedAt: new Date('2026-11-19T00:00:00Z'),
  supplier: null,
  ...overrides,
});

describe('InventoryService', () => {
  let svc: InventoryService;

  const ingredients = { find: jest.fn(), findOne: jest.fn(), save: jest.fn() };
  const purchases = { find: jest.fn(), create: jest.fn(), save: jest.fn() };
  const consumptions = { find: jest.fn() };
  const wastes = { find: jest.fn(), create: jest.fn(), save: jest.fn() };
  const adjustments = { find: jest.fn(), create: jest.fn(), save: jest.fn() };
  const counts = { find: jest.fn(), create: jest.fn(), save: jest.fn() };
  const recipes = { find: jest.fn(), save: jest.fn() };
  const recipeIngredients = { find: jest.fn() };
  const products = { find: jest.fn(), save: jest.fn() };

  const savedConsumptions: unknown[] = [];
  const savedRows: unknown[] = [];
  /** The lots of the store, as the database would keep them. */
  const lots: ReturnType<typeof purchaseRow>[] = [];
  const manager = {
    find: jest.fn(async (entity: { name: string }) => {
      if (entity.name === 'Ingredient') {
        return [ingredientRow()];
      }
      if (entity.name === 'IngredientPurchase') {
        return [purchaseRow()];
      }
      return [];
    }),
    findOne: jest.fn(async () => ingredientRow()),
    create: jest.fn((_entity: unknown, row: unknown) => row),
    save: jest.fn(async (entity: unknown, rows: unknown[] | unknown) => {
      const list = Array.isArray(rows) ? rows : [rows];
      if ((entity as { name?: string })?.name === 'IngredientConsumption') {
        savedConsumptions.push(...list);
      } else {
        savedRows.push(...list);
      }
      return rows;
    }),
    getRepository: jest.fn(() => ({
      find: jest.fn(async () => lots),
      save: jest.fn(async (rows: unknown[]) => rows),
    })),
  };
  const dataSource = {
    transaction: jest.fn(async (cb: (m: unknown) => unknown) => cb(manager)),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    savedConsumptions.length = 0;
    // The row of the ingredient, as the database would keep it: the price
    // that a purchase writes is the price the next read finds.
    let stored = ingredientRow();
    ingredients.findOne.mockImplementation(async () => stored);
    ingredients.find.mockImplementation(async () => [stored]);
    ingredients.save.mockImplementation(async (row: any) => {
      stored = { ...stored, ...row };
      return stored;
    });
    purchases.create.mockImplementation((row: unknown) => row);
    purchases.save.mockImplementation(async (row: unknown) => row);
    purchases.find.mockImplementation(async () => [purchaseRow()]);
    wastes.find.mockImplementation(async () => []);
    wastes.create.mockImplementation((row: unknown) => row);
    wastes.save.mockImplementation(async (row: unknown) => row);
    adjustments.find.mockImplementation(async () => []);
    adjustments.create.mockImplementation((row: unknown) => row);
    adjustments.save.mockImplementation(async (row: unknown) => row);
    counts.find.mockImplementation(async () => []);
    counts.create.mockImplementation((row: unknown) => row);
    counts.save.mockImplementation(async (row: unknown) => row);
    lots.length = 0;
    lots.push(purchaseRow());
    savedRows.length = 0;
    // The consumptions are read twice: once for the stock and once for the
    // suggestion of the minimum (the one of the last days). The mock tells
    // them apart by the filter of the date.
    consumptions.find.mockImplementation(async (options?: any) => {
      if (options?.where?.createdAt) return [];
      return [];
    });
    recipeIngredients.find.mockImplementation(async () => [
      { recipeId: RECIPE_ID, ingredientId: INGREDIENT_ID },
    ]);
    recipes.find.mockImplementation(async () => [
      {
        id: RECIPE_ID,
        utilidad: 100,
        manoObra: 20,
        totalCost: 6,
        suggestedPrice: 12,
        ingredients: [{ ingredientId: INGREDIENT_ID, quantityUsed: 500 }],
      },
    ]);
    recipes.save.mockImplementation(async (row: unknown) => row);
    products.find.mockImplementation(async () => [
      { id: PRODUCT_ID, recipeId: RECIPE_ID, price: 6 },
    ]);
    svc = new InventoryService(
      ingredients as never,
      purchases as never,
      consumptions as never,
      recipes as never,
      recipeIngredients as never,
      products as never,
      wastes as never,
      adjustments as never,
      counts as never,
      dataSource as never,
    );
  });

  describe('repriceRecipesUsing', () => {
    it('recalculates the cost of the recipes that use the ingredient', async () => {
      await svc.repriceRecipesUsing(INGREDIENT_ID);

      // 500 g at 0.0065 the g is S/ 3.25 of ingredients: with the IGV and
      // the labour, the cost is 3.25 + 0.585 + 0.65.
      expect(recipes.save).toHaveBeenCalledWith(
        expect.objectContaining({ totalCost: 3.25 + 3.25 * 0.18 + 3.25 * 0.2 }),
      );
    });

    it('reprices the products of those recipes', async () => {
      await svc.repriceRecipesUsing(INGREDIENT_ID);

      const costoProd = 3.25 + 3.25 * 0.18 + 3.25 * 0.2;
      expect(products.save).toHaveBeenCalledWith([
        expect.objectContaining({
          id: PRODUCT_ID,
          price: costoProd * 2,
        }),
      ]);
    });

    it('reads and writes through the manager of the transaction when there is one', async () => {
      const transactional = {
        getRepository: jest.fn(() => ({
          find: jest.fn(async () => []),
          save: jest.fn(async () => undefined),
        })),
      };

      await svc.repriceRecipesUsing(INGREDIENT_ID, transactional as never);

      expect(transactional.getRepository).toHaveBeenCalledWith(
        RecipeIngredient,
      );
      // The repositories of the service are not used: the chain has to see
      // what the transaction wrote, and only the manager can see it.
      expect(recipeIngredients.find).not.toHaveBeenCalled();
      expect(recipes.save).not.toHaveBeenCalled();
    });
  });

  describe('listPurchases', () => {
    it('answers with the purchases of the ingredient, in both units', async () => {
      const views = await svc.listPurchases(INGREDIENT_ID);

      expect(views).toHaveLength(1);
      expect(views[0]).toEqual(
        expect.objectContaining({
          id: '11111111-1111-4111-8111-111111111111',
          ingredientId: INGREDIENT_ID,
          ingredientName: 'Harina',
          quantity: 3000,
          unitPrice: 0.005,
          // 3000 g bought are 3 KG at S/ 5.00 the KG.
          purchaseQuantity: 3,
          purchaseUnitPrice: 5,
          purchasedAt: new Date('2026-11-19T00:00:00Z'),
          supplier: null,
        }),
      );
    });

    it('refuses an ingredient that does not exist', async () => {
      ingredients.findOne.mockImplementation(async () => null);

      await expect(svc.listPurchases(INGREDIENT_ID)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('stockOf', () => {
    it('is what was bought minus what was used', async () => {
      purchases.find.mockImplementation(async () => [
        purchaseRow({ quantity: 3000 }),
      ]);
      consumptions.find.mockImplementation(async () => [
        { ingredientId: INGREDIENT_ID, quantity: 500 },
      ]);

      const stock = await svc.stockOf([INGREDIENT_ID]);

      expect(stock.get(INGREDIENT_ID)).toBe(2500);
    });

    it('is zero for an ingredient that was never bought', async () => {
      purchases.find.mockImplementation(async () => []);
      consumptions.find.mockImplementation(async () => []);

      const stock = await svc.stockOf([INGREDIENT_ID]);

      expect(stock.get(INGREDIENT_ID)).toBe(0);
    });
  });

  describe('overview', () => {
    it('answers with the stock of every ingredient, in both units', async () => {
      purchases.find.mockImplementation(async () => [
        purchaseRow({ quantity: 3000 }),
      ]);
      consumptions.find.mockImplementation(async () => []);

      const view = await svc.overview();

      expect(view.items).toHaveLength(1);
      expect(view.items[0]).toEqual(
        expect.objectContaining({
          id: INGREDIENT_ID,
          name: 'Harina',
          stock: 3000,
          stockInPurchaseUnits: 3,
          minStock: 0,
          isBelowMinimum: false,
        }),
      );
    });

    it('values the stock at the last price paid', async () => {
      purchases.find.mockImplementation(async () => [
        purchaseRow({ quantity: 3000 }),
      ]);
      consumptions.find.mockImplementation(async () => []);

      const view = await svc.overview();

      // 3000 g at S/ 0.0065 the g is S/ 19.50.
      expect(view.items[0].unitValue).toBeCloseTo(19.5, 5);
      expect(view.totalValue).toBeCloseTo(19.5, 5);
    });

    it('says when the ingredient is below its minimum', async () => {
      ingredients.find.mockImplementation(async () => [
        ingredientRow({ minStock: 4000 }),
      ]);
      purchases.find.mockImplementation(async () => [
        purchaseRow({ quantity: 3000 }),
      ]);
      consumptions.find.mockImplementation(async () => []);

      const view = await svc.overview();

      expect(view.items[0].isBelowMinimum).toBe(true);
      expect(view.lowStockCount).toBe(1);
    });

    it('suggests a minimum from the consumption of the last days', async () => {
      consumptions.find.mockImplementation(async (options?: any) => {
        if (options?.where?.createdAt) {
          // 3000 g in 30 days is 100 g a day: a week of cover is 700 g,
          // rounded up to the kilo the business buys.
          return [{ ingredientId: INGREDIENT_ID, quantity: 3000 }];
        }
        return [];
      });

      const view = await svc.overview();

      expect(view.items[0].suggestedMinStock).toBe(1000);
    });

    it('suggests nothing for an ingredient that is not consumed', async () => {
      const view = await svc.overview();

      expect(view.items[0].suggestedMinStock).toBe(0);
    });

    it('proposes a whole lot of the minimum to buy', async () => {
      ingredients.find.mockImplementation(async () => [
        ingredientRow({ minStock: 2000 }),
      ]);
      purchases.find.mockImplementation(async () => [
        purchaseRow({ quantity: 3000 }),
      ]);
      consumptions.find.mockImplementation(async () => []);

      const view = await svc.overview();

      // The stock is 3000 g and the minimum is 2000 g: it is not below.
      expect(view.purchaseSuggestion).toHaveLength(0);
    });

    it('proposes what is missing when the stock is below the minimum', async () => {
      ingredients.find.mockImplementation(async () => [
        ingredientRow({ minStock: 4000 }),
      ]);
      purchases.find.mockImplementation(async () => [
        purchaseRow({ quantity: 1000 }),
      ]);
      consumptions.find.mockImplementation(async () => []);

      const view = await svc.overview();

      expect(view.purchaseSuggestion).toEqual([
        {
          ingredientId: INGREDIENT_ID,
          ingredientName: 'Harina',
          purchaseUnit: 'KG',
          // A lot of the minimum: 4000 x 2 - 1000 = 7000 g = 7 KG.
          quantity: 7,
          // The last price paid, in the unit the business buys.
          unitPrice: 6.5,
          currentStock: 1000,
          minStock: 4000,
        },
      ]);
    });

    it('does not propose an ingredient whose stock is on its minimum', async () => {
      ingredients.find.mockImplementation(async () => [
        ingredientRow({ minStock: 3000 }),
      ]);
      purchases.find.mockImplementation(async () => [
        purchaseRow({ quantity: 3000 }),
      ]);
      consumptions.find.mockImplementation(async () => []);

      const view = await svc.overview();

      expect(view.items[0].isBelowMinimum).toBe(false);
      expect(view.purchaseSuggestion).toHaveLength(0);
    });

    it('carries the last purchase of the ingredient', async () => {
      purchases.find.mockImplementation(async () => [
        purchaseRow({ purchasedAt: new Date('2026-11-19T00:00:00Z') }),
      ]);
      consumptions.find.mockImplementation(async () => []);

      const view = await svc.overview();

      expect(view.items[0].lastPurchasedAt).toEqual(
        new Date('2026-11-19T00:00:00Z'),
      );
      expect(view.items[0].lastPurchasePrice).toBe(5);
    });
  });

  describe('setMinStock', () => {
    it('saves the minimum of the owner', async () => {
      const view = await svc.setMinStock(INGREDIENT_ID, 2000);

      expect(ingredients.save).toHaveBeenCalledWith(
        expect.objectContaining({ id: INGREDIENT_ID, minStock: 2000 }),
      );
      expect(view.minStock).toBe(2000);
    });

    it('refuses an ingredient that does not exist', async () => {
      ingredients.findOne.mockImplementation(async () => null);

      await expect(svc.setMinStock(INGREDIENT_ID, 100)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('the fifo', () => {
    it('takes from the oldest lot first and leaves the newest alone', async () => {
      lots.length = 0;
      lots.push(
        purchaseRow({
          id: 'aaaaaaa1-1111-4111-8111-111111111111',
          quantity: 2000,
          unitPrice: 0.002,
          remainingQuantity: 2000,
          purchasedAt: new Date('2026-11-01T00:00:00Z'),
        }),
        purchaseRow({
          id: 'bbbbbbb2-2222-4222-8222-222222222222',
          quantity: 3000,
          unitPrice: 0.005,
          remainingQuantity: 3000,
          purchasedAt: new Date('2026-11-10T00:00:00Z'),
        }),
      );

      await svc.consume(manager as never, BATCH_ID, [
        { ingredientId: INGREDIENT_ID, quantity: 500 },
      ]);

      // The oldest lot paid for the 500 grams.
      expect(lots[0].remainingQuantity).toBe(1500);
      expect(lots[1].remainingQuantity).toBe(3000);
      expect(savedConsumptions).toEqual([
        {
          batchId: BATCH_ID,
          ingredientId: INGREDIENT_ID,
          quantity: 500,
          unitCost: 0.002,
        },
      ]);
    });

    it('takes from two lots when the oldest one is not enough', async () => {
      lots.length = 0;
      lots.push(
        purchaseRow({
          id: 'aaaaaaa1-1111-4111-8111-111111111111',
          quantity: 2000,
          unitPrice: 0.002,
          remainingQuantity: 2000,
          purchasedAt: new Date('2026-11-01T00:00:00Z'),
        }),
        purchaseRow({
          id: 'bbbbbbb2-2222-4222-8222-222222222222',
          quantity: 3000,
          unitPrice: 0.005,
          remainingQuantity: 3000,
          purchasedAt: new Date('2026-11-10T00:00:00Z'),
        }),
      );

      await svc.consume(manager as never, BATCH_ID, [
        { ingredientId: INGREDIENT_ID, quantity: 2500 },
      ]);

      expect(lots[0].remainingQuantity).toBe(0);
      expect(lots[1].remainingQuantity).toBe(2500);
      // The average of the two lots: (2000 x 0.002 + 500 x 0.005) / 2500.
      expect(savedConsumptions[0]).toEqual(
        expect.objectContaining({
          unitCost: (2000 * 0.002 + 500 * 0.005) / 2500,
        }),
      );
    });

    it('values what is left of the store at the fifo prices', async () => {
      purchases.find.mockImplementation(async () => [
        purchaseRow({
          quantity: 3000,
          unitPrice: 0.005,
          remainingQuantity: 1500,
        }),
      ]);

      const values = await svc.fifoValueOf([INGREDIENT_ID]);

      expect(values.get(INGREDIENT_ID)).toBeCloseTo(7.5, 6);
    });
  });

  describe('waste', () => {
    it('registers the waste and takes it from the oldest lot', async () => {
      lots.length = 0;
      lots.push(purchaseRow({ remainingQuantity: 3000 }));

      const waste = await svc.waste(
        {
          ingredientId: INGREDIENT_ID,
          quantity: 500,
          reason: 'Derrame',
          notes: 'Se cayó el balde',
        },
        'owner-1',
      );

      expect(waste).toEqual(
        expect.objectContaining({
          ingredientId: INGREDIENT_ID,
          ingredientName: 'Harina',
          quantity: 500,
          unitCost: 0.005,
          totalCost: 2.5,
          reason: 'Derrame',
          notes: 'Se cayó el balde',
        }),
      );
      expect(lots[0].remainingQuantity).toBe(2500);
    });

    it('refuses a waste of material that is not there', async () => {
      // Inside the transaction the stock is read through the manager.
      manager.find.mockImplementation(async (entity: { name: string }) => {
        if (entity.name === 'Ingredient') return [ingredientRow()];
        return [];
      });

      await expect(
        svc.waste(
          { ingredientId: INGREDIENT_ID, quantity: 500, reason: 'Roto' },
          'owner-1',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('refuses a waste without a reason', async () => {
      await expect(
        svc.waste(
          { ingredientId: INGREDIENT_ID, quantity: 500, reason: '  ' },
          'owner-1',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('count', () => {
    it('writes the difference of every line and corrects the stock', async () => {
      manager.find.mockImplementation(async (entity: { name: string }) => {
        if (entity.name === 'Ingredient') return [ingredientRow()];
        if (entity.name === 'IngredientPurchase') {
          return [purchaseRow({ quantity: 3000 })];
        }
        return [];
      });
      lots.length = 0;
      lots.push(purchaseRow({ remainingQuantity: 3000 }));

      const count = await svc.count(
        {
          notes: 'Conteo del lunes',
          lines: [{ ingredientId: INGREDIENT_ID, countedQuantity: 2500 }],
        },
        'owner-1',
      );

      expect(count.lines).toEqual([
        expect.objectContaining({
          ingredientId: INGREDIENT_ID,
          ingredientName: 'Harina',
          countedQuantity: 2500,
          systemQuantity: 3000,
          difference: -500,
          unitCost: 0.005,
          totalCost: 2.5,
        }),
      ]);
      expect(count.totalDifference).toBe(-500);
      // The difference leaves the store like a consumption.
      expect(lots[0].remainingQuantity).toBe(2500);
    });

    it('values the material that was found at the price of today', async () => {
      manager.find.mockImplementation(async (entity: { name: string }) => {
        if (entity.name === 'Ingredient') return [ingredientRow()];
        if (entity.name === 'IngredientPurchase') {
          return [purchaseRow({ quantity: 1000 })];
        }
        return [];
      });

      const count = await svc.count(
        { lines: [{ ingredientId: INGREDIENT_ID, countedQuantity: 1500 }] },
        'owner-1',
      );

      expect(count.lines[0]).toEqual(
        expect.objectContaining({
          difference: 500,
          // The price of today: 6.50 the kilo, so 0.0065 the gram.
          unitCost: 0.0065,
          totalCost: 3.25,
        }),
      );
    });

    it('refuses a count without lines', async () => {
      await expect(svc.count({ lines: [] }, 'owner-1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('refuses the same ingredient twice', async () => {
      await expect(
        svc.count(
          {
            lines: [
              { ingredientId: INGREDIENT_ID, countedQuantity: 1 },
              { ingredientId: INGREDIENT_ID, countedQuantity: 2 },
            ],
          },
          'owner-1',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('the ledger of movements', () => {
    it('shows every movement of the stock, the most recent first', async () => {
      ingredients.find.mockImplementation(async () => [ingredientRow()]);
      purchases.find.mockImplementation(async () => [
        purchaseRow({ purchasedAt: new Date('2026-11-19T00:00:00Z') }),
      ]);
      consumptions.find.mockImplementation(async () => [
        {
          id: 'consumption-1',
          batchId: BATCH_ID,
          ingredientId: INGREDIENT_ID,
          quantity: 500,
          unitCost: 0.005,
          createdAt: new Date('2026-11-20T00:00:00Z'),
        },
      ]);
      wastes.find.mockImplementation(async () => [
        {
          id: 'waste-1',
          ingredientId: INGREDIENT_ID,
          quantity: 100,
          unitCost: 0.005,
          reason: 'Roto',
          createdAt: new Date('2026-11-21T00:00:00Z'),
        },
      ]);
      adjustments.find.mockImplementation(async () => [
        {
          id: 'adjustment-1',
          ingredientId: INGREDIENT_ID,
          difference: -50,
          unitCost: 0.005,
          totalCost: 0.25,
          reason: 'Conteo físico',
          createdAt: new Date('2026-11-21T12:00:00Z'),
        },
      ]);

      const rows = await svc.movements({});

      expect(rows.map((row) => row.type)).toEqual([
        'ADJUSTMENT',
        'WASTE',
        'CONSUMPTION',
        'PURCHASE',
      ]);
      // What leaves the store leaves with a minus sign.
      const consumption = rows.find((row) => row.type === 'CONSUMPTION');
      expect(consumption?.quantity).toBe(-500);
      expect(consumption?.totalCost).toBe(2.5);
      expect(consumption?.description).toBe('Producción');
      const purchase = rows.find((row) => row.type === 'PURCHASE');
      expect(purchase?.quantity).toBe(3000);
      expect(purchase?.description).toBe('Compra');
      const waste = rows.find((row) => row.type === 'WASTE');
      expect(waste?.description).toBe('Merma: Roto');
    });

    it('filters by type', async () => {
      purchases.find.mockImplementation(async () => [purchaseRow()]);
      consumptions.find.mockImplementation(async () => []);

      const rows = await svc.movements({ type: 'PURCHASE' });

      expect(rows).toHaveLength(1);
      expect(rows[0].type).toBe('PURCHASE');
    });

    it('filters by the days of Lima', async () => {
      purchases.find.mockImplementation(async () => [
        purchaseRow({ purchasedAt: new Date('2026-11-19T12:00:00Z') }),
      ]);
      consumptions.find.mockImplementation(async () => []);

      // The day of Lima starts at 00:00 of Lima: a purchase of the evening
      // belongs to the day it was made, not to the next one.
      const rows = await svc.movements({
        from: '2026-11-19',
        to: '2026-11-19',
      });

      expect(rows).toHaveLength(1);
      expect(rows[0].type).toBe('PURCHASE');

      const empty = await svc.movements({ from: '2026-11-20' });
      expect(empty).toHaveLength(0);
    });

    it('filters by ingredient', async () => {
      purchases.find.mockImplementation(async () => [purchaseRow()]);
      consumptions.find.mockImplementation(async () => []);

      const rows = await svc.movements({ ingredientId: INGREDIENT_ID });

      expect(rows).toHaveLength(1);
      expect(rows[0].ingredientId).toBe(INGREDIENT_ID);
    });
  });

  describe('consume', () => {
    it('takes the ingredients of the batch from the stock', async () => {
      await svc.consume(manager as never, BATCH_ID, [
        { ingredientId: INGREDIENT_ID, quantity: 500 },
      ]);

      // The cost is the fifo cost of the lot it took: 0.005 the gram.
      expect(savedConsumptions).toEqual([
        {
          batchId: BATCH_ID,
          ingredientId: INGREDIENT_ID,
          quantity: 500,
          unitCost: 0.005,
        },
      ]);
    });

    it('refuses the batch when the stock is short, and says what is missing', async () => {
      await expect(
        svc.consume(manager as never, BATCH_ID, [
          { ingredientId: INGREDIENT_ID, quantity: 4000 },
        ]),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(savedConsumptions).toHaveLength(0);
    });

    it('refuses the batch when the ingredient was never bought', async () => {
      manager.find.mockImplementation(async (entity: { name: string }) => {
        if (entity.name === 'Ingredient') {
          return [ingredientRow()];
        }
        return [];
      });

      await expect(
        svc.consume(manager as never, BATCH_ID, [
          { ingredientId: INGREDIENT_ID, quantity: 500 },
        ]),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(savedConsumptions).toHaveLength(0);
    });
  });
});
