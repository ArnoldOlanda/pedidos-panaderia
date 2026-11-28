import { ConflictException, NotFoundException } from '@nestjs/common';
import { CategoriesService } from './categories.service';

// @nestjs/typeorm@12 ships pure ESM, which jest cannot parse. The service
// imports it transitively, so it is stubbed the same way the other specs in
// this repo do.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'REPO',
}));

const CATEGORY_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const categoryRow = (
  overrides: Partial<{
    id: string;
    name: string;
    slug: string;
    position: number;
  }> = {},
) => ({
  id: CATEGORY_ID,
  name: 'Panadería',
  slug: 'panaderia',
  position: 0,
  createdAt: new Date('2026-11-27T00:00:00.000Z'),
  updatedAt: new Date('2026-11-27T00:00:00.000Z'),
  ...overrides,
});

describe('CategoriesService', () => {
  let svc: CategoriesService;

  const categories = {
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
    createQueryBuilder: jest.fn(),
  };
  const products = { find: jest.fn() };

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
    categories.createQueryBuilder.mockReturnValue(queryBuilder);

    categories.find.mockImplementation(async () => [categoryRow()]);
    // The mock answers by what it is asked for: the category of the slug
    // 'panaderia' exists, any other slug is free.
    categories.findOne.mockImplementation(
      async ({ where }: { where?: Record<string, unknown> }) => {
        if (where && 'slug' in where) {
          return where.slug === 'panaderia' ? categoryRow() : null;
        }
        return categoryRow();
      },
    );
    categories.create.mockImplementation((row: unknown) => ({
      ...(row as object),
      id: CATEGORY_ID,
      createdAt: new Date('2026-11-27T00:00:00.000Z'),
    }));
    categories.save.mockImplementation(async (row: unknown) => row);
    categories.delete.mockImplementation(async () => ({ affected: 1 }));

    products.find.mockImplementation(async () => [
      { categoryId: CATEGORY_ID },
      { categoryId: CATEGORY_ID },
      { categoryId: null },
    ]);

    svc = new CategoriesService(categories as never, products as never);
  });

  describe('list', () => {
    it('says how many products of the public catalog each category has', async () => {
      const views = await svc.list();

      expect(views).toHaveLength(1);
      expect(views[0].name).toBe('Panadería');
      expect(views[0].slug).toBe('panaderia');
      expect(views[0].productCount).toBe(2);
    });

    it('counts only the products the buyer can see', async () => {
      products.find.mockImplementation(async () => [
        { categoryId: CATEGORY_ID },
        { categoryId: CATEGORY_ID },
        { categoryId: OTHER_ID },
      ]);

      const views = await svc.list();

      // The hidden products are not in the public catalog: the count is read
      // from the products the buyer sees.
      expect(products.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ visibility: expect.anything() }),
        }),
      );
      expect(views[0].productCount).toBe(2);
    });
  });

  describe('create', () => {
    it('derives the slug from the name', async () => {
      categories.create.mockImplementation((row: unknown) => ({
        ...(row as object),
        id: CATEGORY_ID,
        createdAt: new Date('2026-11-27T00:00:00.000Z'),
      }));

      const view = await svc.create({ name: 'Tortas' });

      expect(view.slug).toBe('tortas');
      expect(view.name).toBe('Tortas');
    });

    it('writes the name without the spaces around it', async () => {
      const view = await svc.create({ name: '  Postres  ' });

      expect(view.name).toBe('Postres');
    });

    it('refuses a name that is already taken, without case mattering', async () => {
      queryBuilder.getOne.mockImplementation(async () => categoryRow());

      await expect(svc.create({ name: 'panaderia' })).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('puts a category that does not say where it goes last', async () => {
      categories.find.mockImplementation(async () => [
        categoryRow({ position: 3 }),
      ]);

      const view = await svc.create({ name: 'Bebidas' });

      expect(view.position).toBe(4);
    });
  });

  describe('update', () => {
    it('brings a new slug with a new name', async () => {
      const view = await svc.update(CATEGORY_ID, { name: 'Pastelería' });

      expect(view.name).toBe('Pastelería');
      expect(view.slug).toBe('pasteleria');
    });

    it('keeps the name and the slug when only the order moves', async () => {
      const view = await svc.update(CATEGORY_ID, { position: 2 });

      expect(view.name).toBe('Panadería');
      expect(view.slug).toBe('panaderia');
      expect(view.position).toBe(2);
    });

    it('refuses a name that another category already uses', async () => {
      queryBuilder.getOne.mockImplementation(async () =>
        categoryRow({ id: OTHER_ID }),
      );

      await expect(
        svc.update(CATEGORY_ID, { name: 'Tortas' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('says that the category does not exist', async () => {
      categories.findOne.mockImplementation(async () => null);

      await expect(svc.update(CATEGORY_ID, { name: 'Tortas' })).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('remove', () => {
    it('removes the category without touching its products', async () => {
      await svc.remove(CATEGORY_ID);

      expect(categories.delete).toHaveBeenCalledWith({ id: CATEGORY_ID });
    });

    it('says that the category does not exist', async () => {
      categories.findOne.mockImplementation(async () => null);

      await expect(svc.remove(CATEGORY_ID)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('findBySlug', () => {
    it('finds the category of that slug', async () => {
      const found = await svc.findBySlug('panaderia');

      expect(found?.id).toBe(CATEGORY_ID);
    });

    it('answers nothing for an empty slug', async () => {
      const found = await svc.findBySlug('   ');

      expect(found).toBeNull();
      expect(categories.findOne).not.toHaveBeenCalled();
    });
  });
});
