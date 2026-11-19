import { BadRequestException } from '@nestjs/common';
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
const STAFF_ID = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

const ingredientRow = (
  overrides: Partial<{
    id: string;
    name: string;
    purchasePrice: number;
    conversionFactor: number;
    stockTracked: boolean;
  }> = {},
) => ({
  id: INGREDIENT_ID,
  name: 'Harina',
  purchasePrice: 5,
  conversionFactor: 1000,
  stockTracked: true,
  ...overrides,
});

const purchaseRow = (
  overrides: Partial<{
    id: string;
    ingredientId: string;
    quantity: number;
    unitPrice: number;
    purchasedAt: Date;
    supplier: string | null;
  }> = {},
) => ({
  id: '11111111-1111-4111-8111-111111111111',
  ingredientId: INGREDIENT_ID,
  quantity: 3000,
  unitPrice: 0.005,
  purchasedAt: new Date('2026-11-19T00:00:00Z'),
  supplier: null,
  ...overrides,
});

describe('InventoryService', () => {
  let svc: InventoryService;

  const ingredients = { find: jest.fn(), findOne: jest.fn(), save: jest.fn() };
  const purchases = { find: jest.fn(), create: jest.fn(), save: jest.fn() };
  const consumptions = { find: jest.fn() };
  const recipes = { find: jest.fn(), save: jest.fn() };
  const recipeIngredients = { find: jest.fn() };
  const products = { find: jest.fn(), save: jest.fn() };

  const savedConsumptions: unknown[] = [];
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
    create: jest.fn((_entity: unknown, row: unknown) => row),
    save: jest.fn(async (_entity: unknown, rows: unknown[]) => {
      savedConsumptions.push(...rows);
      return rows;
    }),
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
    consumptions.find.mockImplementation(async () => []);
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
    products.save.mockImplementation(async (row: unknown) => row);
    svc = new InventoryService(
      ingredients as never,
      purchases as never,
      consumptions as never,
      recipes as never,
      recipeIngredients as never,
      products as never,
    );
  });

  describe('registerPurchase', () => {
    it('makes the price of the ingredient the last one that was paid', async () => {
      await svc.registerPurchase(
        INGREDIENT_ID,
        { quantity: 3, unitPrice: 6.5 },
        STAFF_ID,
      );

      expect(ingredients.save).toHaveBeenCalledWith(
        expect.objectContaining({ purchasePrice: 6.5 }),
      );
    });

    it('stores the purchase in the usage unit of the ingredient', async () => {
      // 3 KG bought at S/ 6.50 the KG are 3000 g at 0.00217 the g.
      await svc.registerPurchase(
        INGREDIENT_ID,
        { quantity: 3, unitPrice: 6.5 },
        STAFF_ID,
      );

      expect(purchases.create).toHaveBeenCalledWith(
        expect.objectContaining({
          ingredientId: INGREDIENT_ID,
          quantity: 3000,
          unitPrice: 6.5 / 1000,
        }),
      );
    });

    it('recalculates the cost of the recipes that use the ingredient', async () => {
      await svc.registerPurchase(
        INGREDIENT_ID,
        { quantity: 3, unitPrice: 6.5 },
        STAFF_ID,
      );

      // 500 g at 0.0065 the g is S/ 3.25 of ingredients: with the IGV and
      // the labour, the cost is 3.25 + 0.585 + 0.65.
      expect(recipes.save).toHaveBeenCalledWith(
        expect.objectContaining({ totalCost: 3.25 + 3.25 * 0.18 + 3.25 * 0.2 }),
      );
    });

    it('reprices the products of those recipes', async () => {
      await svc.registerPurchase(
        INGREDIENT_ID,
        { quantity: 3, unitPrice: 6.5 },
        STAFF_ID,
      );

      const costoProd = 3.25 + 3.25 * 0.18 + 3.25 * 0.2;
      expect(products.save).toHaveBeenCalledWith([
        expect.objectContaining({
          id: PRODUCT_ID,
          price: costoProd * 2,
        }),
      ]);
    });

    it('refuses a purchase of an ingredient that does not exist', async () => {
      ingredients.findOne.mockImplementation(async () => null);

      await expect(
        svc.registerPurchase(INGREDIENT_ID, { quantity: 3, unitPrice: 6.5 }, STAFF_ID),
      ).rejects.toThrow();
    });
  });

  describe('stockOf', () => {
    it('is what was bought minus what was used', async () => {
      purchases.find.mockImplementation(async () => [purchaseRow({ quantity: 3000 })]);
      consumptions.find.mockImplementation(async () => [
        { ingredientId: INGREDIENT_ID, quantity: 500 },
      ]);

      const stock = await svc.stockOf([INGREDIENT_ID]);

      expect(stock.get(INGREDIENT_ID)).toBe(2500);
    });

    it('is null when the stock of the ingredient is not counted', async () => {
      ingredients.find.mockImplementation(async () => [
        ingredientRow({ stockTracked: false }),
      ]);

      const stock = await svc.stockOf([INGREDIENT_ID]);

      expect(stock.get(INGREDIENT_ID)).toBeNull();
    });
  });

  describe('consume', () => {
    it('takes the ingredients of the batch from the stock', async () => {
      await svc.consume(
        manager as never,
        BATCH_ID,
        [{ ingredientId: INGREDIENT_ID, quantity: 500 }],
      );

      expect(savedConsumptions).toEqual([
        { batchId: BATCH_ID, ingredientId: INGREDIENT_ID, quantity: 500 },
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

    it('does not take the ingredients whose stock is not counted', async () => {
      manager.find.mockImplementation(async (entity: { name: string }) => {
        if (entity.name === 'Ingredient') {
          return [ingredientRow({ stockTracked: false })];
        }
        return [];
      });

      await svc.consume(manager as never, BATCH_ID, [
        { ingredientId: INGREDIENT_ID, quantity: 4000 },
      ]);

      expect(savedConsumptions).toHaveLength(0);
    });
  });
});
