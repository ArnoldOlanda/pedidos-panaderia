import { BadRequestException, ForbiddenException, Logger } from '@nestjs/common';
import { NotFoundException } from '@nestjs/common';
import { Between, LessThanOrEqual, MoreThan, MoreThanOrEqual } from 'typeorm';
import { OrdersService } from './orders.service';
import { WebpushService } from '../push/webpush.service';
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'ORDERS_REPO',
}));

const DEVICE_ID = '11111111-1111-1111-1111-111111111111';
const VENDOR = '22222222-2222-2222-2222-222222222222';
const ORDER_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const ITEM_ID = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';
const PRODUCT_ID = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const OTHER_PRODUCT_ID = 'ffffffff-ffff-ffff-ffff-ffffffffffff';
const BUYER_ID = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
const BUSINESS_ID = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
const OTHER_BUSINESS_ID = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';

const product = (o: Partial<{
  id: string;
  name: string;
  price: number;
  visibility: 'VISIBLE' | 'HIDDEN' | 'SOLD_OUT';
  createdById: string;
  createdBy: { id: string; businessId: string };
}> = {}) => ({
  id: PRODUCT_ID,
  name: 'Pan de chocolate',
  price: 35,
  visibility: 'VISIBLE' as const,
  createdById: VENDOR,
  // The creator of the product carries the business of the product: it is
  // the business the order belongs to.
  createdBy: { id: VENDOR, businessId: BUSINESS_ID },
  ...o,
});

const orderItem = (o: Partial<{
  id: string;
  orderId: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  position: number;
}> = {}) => ({
  id: ITEM_ID,
  orderId: ORDER_ID,
  productId: PRODUCT_ID,
  productName: 'Pan de chocolate',
  quantity: 2,
  unitPrice: 35,
  position: 0,
  ...o,
});

const order = (o: Partial<{
  id: string;
  status: 'PENDIENTE' | 'LISTO' | 'ENTREGADO';
  items: ReturnType<typeof orderItem>[];
  buyerId: string | null;
  buyerDeviceId: string | null;
  businessId: string;
  deliveryChannel: 'DELIVERY' | 'PICKUP';
  paymentMethod: 'YAPE' | 'CASH';
  paymentStatus: 'PENDING' | 'PAID';
  paidAt: Date | null;
}> = {}) => ({
  id: ORDER_ID,
  status: 'PENDIENTE' as const,
  items: [orderItem()],
  buyerId: BUYER_ID,
  buyerDeviceId: DEVICE_ID,
  businessId: BUSINESS_ID,
  deliveryChannel: 'DELIVERY' as const,
  paymentMethod: 'CASH' as const,
  paymentStatus: 'PENDING' as const,
  paidAt: null,
  ...o,
});

const baseDto = () => ({
  items: [{ productId: PRODUCT_ID, quantity: 2 }],
  name: 'Bruno',
  phone: '999888777',
  address: 'Av. Siempre Viva 742',
  note: 'Sin azúcar, por favor',
  buyerDeviceId: DEVICE_ID,
});

/** The buyer of the session: an account with a confirmed email. */
const buyer = (over: Partial<{ id: string; emailVerified: boolean }> = {}) => ({
  id: BUYER_ID,
  emailVerified: true,
  ...over,
});

/** The owner of the business of the session. */
const owner = (over: Partial<{ id: string; businessId: string }> = {}) => ({
  id: VENDOR,
  businessId: BUSINESS_ID,
  ...over,
});

/** An employee of the business of the session. */
const employee = (over: Partial<{ id: string; businessId: string }> = {}) => ({
  id: '99999999-9999-9999-9999-999999999999',
  businessId: BUSINESS_ID,
  ...over,
});

/** Somebody of another business. */
const outsider = (over: Partial<{ id: string; businessId: string }> = {}) => ({
  id: '88888888-8888-8888-8888-888888888888',
  businessId: OTHER_BUSINESS_ID,
  ...over,
});

describe('OrdersService', () => {
  let svc: OrdersService;
  const orders = {
    findOne: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    create: jest.fn(),
    createQueryBuilder: jest.fn(),
  };
  const orderItems = { create: jest.fn() };
  const products = { find: jest.fn(), findOne: jest.fn() };
  const webpush = { sendToDevice: jest.fn(), sendToBusiness: jest.fn() };
  // The stock of the production: an order of a product with stock control
  // takes its units from the batches.
  const stock = { reserve: jest.fn(), markDelivered: jest.fn() };
  // The transaction the order opens: the order, its lines and the units it
  // reserves are written together or not at all.
  const manager = {
    save: jest.fn(),
    findOne: jest.fn(),
  };
  const dataSource = {
    transaction: jest.fn(async (work: (m: typeof manager) => Promise<unknown>) => work(manager)),
  };
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    orders.findOne.mockReset();
    orders.save.mockReset();
    orders.find.mockReset();
    orders.create.mockReset();
    orders.createQueryBuilder.mockReset();
    orderItems.create.mockReset();
    products.find.mockReset();
    products.findOne.mockReset();
    webpush.sendToDevice.mockReset();
    webpush.sendToBusiness.mockReset();
    stock.reserve.mockReset();
    stock.markDelivered.mockReset();
    manager.save.mockReset();
    manager.findOne.mockReset();
    dataSource.transaction.mockClear();
    errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    orders.create.mockImplementation((o: any) => o);
    orderItems.create.mockImplementation((o: any) => o);
    // The catalog answers with the products that exist: the service asks
    // for all of them at once.
    products.find.mockImplementation(async () => [product()]);
    manager.save.mockImplementation(async (_entity: unknown, row: any) => {
      if (Array.isArray(row)) {
        return row.map((item) => ({ ...item, id: ITEM_ID }));
      }
      return { ...row, id: ORDER_ID };
    });
    manager.findOne.mockImplementation(async () => order());

    svc = new OrdersService(
      orders as any,
      orderItems as any,
      products as any,
      webpush as any,
      stock as any,
      dataSource as any,
    );
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  describe('create', () => {
    it('reserves the units of the production of every line of the order', async () => {
      const dto = baseDto();
      products.find.mockResolvedValue([product()]);
      stock.reserve.mockImplementation(async () => undefined);

      await svc.create(dto, buyer());

      expect(stock.reserve).toHaveBeenCalledWith(
        manager,
        ORDER_ID,
        PRODUCT_ID,
        dto.items[0].quantity,
      );
    });

    it('does not save the order when there is not enough stock', async () => {
      const dto = baseDto();
      products.find.mockResolvedValue([product()]);
      stock.reserve.mockImplementation(async () => {
        throw new BadRequestException('No hay stock suficiente');
      });

      await expect(svc.create(dto, buyer())).rejects.toBeInstanceOf(
        BadRequestException,
      );
      // The order is written inside the transaction, so the rejection rolls
      // the whole thing back: there is no order without its stock.
      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    });

    it('persists the buyer snapshot and returns the saved order', async () => {
      const dto = baseDto();

      const saved = await svc.create(dto, buyer());

      expect(orders.create).toHaveBeenCalledWith(
        expect.objectContaining({
          buyerId: BUYER_ID,
          buyerName: dto.name,
          buyerPhone: dto.phone,
          buyerAddress: dto.address,
          buyerNote: dto.note,
          buyerDeviceId: dto.buyerDeviceId,
          status: 'PENDIENTE',
        }),
      );
      expect(saved.buyerName).toBe(dto.name);
      expect(saved.buyerPhone).toBe(dto.phone);
      expect(saved.buyerAddress).toBe(dto.address);
      expect(saved.buyerNote).toBe(dto.note);
      expect(saved.buyerDeviceId).toBe(dto.buyerDeviceId);
      expect(saved.buyerId).toBe(BUYER_ID);
    });

    it('makes one order with a line per product of the cart', async () => {
      // A cart is a purchase: two products, one order, one payment to
      // confirm.
      const dto = {
        ...baseDto(),
        items: [
          { productId: PRODUCT_ID, quantity: 2 },
          { productId: OTHER_PRODUCT_ID, quantity: 1 },
        ],
      };
      products.find.mockResolvedValue([
        product(),
        product({
          id: OTHER_PRODUCT_ID,
          name: 'Torta de chocolate',
          price: 70,
        }),
      ]);

      const saved = await svc.create(dto, buyer());

      // One order, not one order per product.
      expect(manager.save).toHaveBeenCalledTimes(2);
      expect(saved.items).toHaveLength(2);
      expect(saved.items[0].productName).toBe('Pan de chocolate');
      expect(saved.items[1].productName).toBe('Torta de chocolate');
      expect(saved.items[1].quantity).toBe(1);
    });

    it('keeps a snapshot of the price and the name of each product', async () => {
      // The price of the catalog moves with the recipe, but the price of an
      // order already placed does not: the line carries its own snapshot.
      const dto = baseDto();
      products.find.mockResolvedValue(
        [product({ name: 'Torta de chocolate', price: 35 })],
      );

      const saved = await svc.create(dto, buyer());

      expect(orderItems.create).toHaveBeenCalledWith(
        expect.objectContaining({
          unitPrice: 35,
          productName: 'Torta de chocolate',
          quantity: 2,
        }),
      );
      expect(saved.items[0].unitPrice).toBe(35);
      expect(saved.items[0].productName).toBe('Torta de chocolate');
    });

    it('takes the price from the catalog and never from the request', async () => {
      // The client does not say what a product costs: the backend reads the
      // product and keeps the snapshot of the price of the day.
      const dto = {
        ...baseDto(),
        items: [{ productId: PRODUCT_ID, quantity: 1, unitPrice: 1, price: 1 }],
      } as any;
      products.find.mockResolvedValue([product({ price: 35 })]);

      const saved = await svc.create(dto, buyer());

      expect(saved.items[0].unitPrice).toBe(35);
    });

    it('keeps the lines in the order of the cart', async () => {
      // The first product the buyer added is the first line: the place of
      // the line is what says which one was first.
      const dto = {
        ...baseDto(),
        items: [
          { productId: OTHER_PRODUCT_ID, quantity: 1 },
          { productId: PRODUCT_ID, quantity: 2 },
        ],
      };
      products.find.mockResolvedValue([
        product(),
        product({ id: OTHER_PRODUCT_ID, name: 'Torta de chocolate', price: 70 }),
      ]);
      manager.findOne.mockImplementation(async () =>
        order({
          items: [
            orderItem({ productId: PRODUCT_ID, quantity: 2, unitPrice: 35, position: 1 }),
            orderItem({
              id: 'other-item',
              productId: OTHER_PRODUCT_ID,
              productName: 'Torta de chocolate',
              quantity: 1,
              unitPrice: 70,
              position: 0,
            }),
          ],
        }),
      );

      const saved = await svc.create(dto, buyer());

      expect(saved.items[0].productName).toBe('Torta de chocolate');
      expect(saved.items[1].productName).toBe('Pan de chocolate');
      expect(orderItems.create).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ productId: OTHER_PRODUCT_ID, position: 0 }),
      );
      expect(orderItems.create).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ productId: PRODUCT_ID, position: 1 }),
      );
    });
    it('adds up the total of the lines', async () => {
      const dto = {
        ...baseDto(),
        items: [
          { productId: PRODUCT_ID, quantity: 2 },
          { productId: OTHER_PRODUCT_ID, quantity: 1 },
        ],
      };
      products.find.mockResolvedValue([
        product({ price: 35 }),
        product({ id: OTHER_PRODUCT_ID, price: 70 }),
      ]);
      manager.findOne.mockImplementation(async () =>
        order({
          items: [
            orderItem({ productId: PRODUCT_ID, quantity: 2, unitPrice: 35 }),
            orderItem({
              id: 'other-item',
              productId: OTHER_PRODUCT_ID,
              productName: 'Torta de chocolate',
              quantity: 1,
              unitPrice: 70,
            }),
          ],
        }),
      );

      const saved = await svc.create(dto, buyer());

      expect(saved.total).toBe(140);
    });

    it('merges two lines of the same product into one', async () => {
      // The cart is keyed by product: two lines of it are one purchase.
      const dto = {
        ...baseDto(),
        items: [
          { productId: PRODUCT_ID, quantity: 1 },
          { productId: PRODUCT_ID, quantity: 2 },
        ],
      };

      const saved = await svc.create(dto, buyer());

      expect(saved.items).toHaveLength(1);
      expect(saved.items[0].quantity).toBe(3);
    });

    it('refuses more than ten units of the same product', async () => {
      const dto = {
        ...baseDto(),
        items: [
          { productId: PRODUCT_ID, quantity: 6 },
          { productId: PRODUCT_ID, quantity: 6 },
        ],
      };

      await expect(svc.create(dto, buyer())).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(svc.create(dto, buyer())).rejects.toThrow(
        'El máximo es de 10 unidades por pedido',
      );
    });

    it('refuses an empty cart with a clean message', async () => {
      // The rules of the cart are checked here and not in the DTO: the pipe
      // answers with the path of the field (`items.0.…`), and the message
      // the buyer reads has to be a clean sentence.
      const empty = { ...baseDto(), items: [] };

      await expect(svc.create(empty, buyer())).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(svc.create(empty, buyer())).rejects.toThrow(
        'El carrito está vacío',
      );
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('refuses a cart that is not there at all', async () => {
      // The old body (a single product, no `items`) is not a cart.
      const withoutItems = { ...baseDto(), items: undefined } as any;

      await expect(svc.create(withoutItems, buyer())).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(svc.create(withoutItems, buyer())).rejects.toThrow(
        'El carrito está vacío',
      );
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('refuses a cart with more than twenty products', async () => {
      const many = {
        ...baseDto(),
        items: Array.from({ length: 21 }, (_, index) => ({
          productId: `product-${index}`,
          quantity: 1,
        })),
      };

      await expect(svc.create(many, buyer())).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(svc.create(many, buyer())).rejects.toThrow(
        'El máximo es de 20 productos por pedido',
      );
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('refuses a cart with products of two businesses', async () => {
      const dto = {
        ...baseDto(),
        items: [
          { productId: PRODUCT_ID, quantity: 1 },
          { productId: OTHER_PRODUCT_ID, quantity: 1 },
        ],
      };
      products.find.mockResolvedValue([
        product(),
        product({
          id: OTHER_PRODUCT_ID,
          createdBy: { id: 'other-user', businessId: OTHER_BUSINESS_ID },
        }),
      ]);

      await expect(svc.create(dto, buyer())).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(svc.create(dto, buyer())).rejects.toThrow(
        'Los productos del carrito son de negocios distintos',
      );
    });

    it('belongs to the business of the creator of the product, with the default channel and payment', async () => {
      // The order belongs to the business of the product, not to the buyer:
      // that business is the one that will operate the order.
      const dto = baseDto();
      products.find.mockResolvedValue([
        product({ createdBy: { id: 'other-user', businessId: BUSINESS_ID } }),
      ]);

      const saved = await svc.create(dto, buyer());

      expect(saved.businessId).toBe(BUSINESS_ID);
      expect(saved.deliveryChannel).toBe('DELIVERY');
      expect(saved.paymentMethod).toBe('CASH');
      expect(saved.paymentStatus).toBe('PENDING');
      expect(saved.paidAt).toBeNull();
    });

    it('keeps the channel and the payment method the buyer declared', async () => {
      const dto = {
        ...baseDto(),
        deliveryChannel: 'PICKUP',
        paymentMethod: 'YAPE',
      } as const;

      const saved = await svc.create(dto, buyer());

      expect(saved.deliveryChannel).toBe('PICKUP');
      expect(saved.paymentMethod).toBe('YAPE');
      expect(saved.paymentStatus).toBe('PENDING');
    });

    it('refuses a delivery without address', async () => {
      const dto = {
        ...baseDto(),
        address: undefined,
        deliveryChannel: 'DELIVERY',
      } as const;

      await expect(svc.create(dto, buyer())).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(svc.create(dto, buyer())).rejects.toThrow(
        'La dirección es obligatoria para la entrega a domicilio',
      );
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('refuses a delivery with a blank address', async () => {
      const dto = {
        ...baseDto(),
        address: '   ',
        deliveryChannel: 'DELIVERY',
      } as const;

      await expect(svc.create(dto, buyer())).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('accepts a pickup in the store without address and keeps it empty', async () => {
      const dto = {
        ...baseDto(),
        address: undefined,
        deliveryChannel: 'PICKUP',
      } as const;

      const saved = await svc.create(dto, buyer());

      expect(saved.deliveryChannel).toBe('PICKUP');
      expect(saved.buyerAddress).toBe('');
      expect(manager.save).toHaveBeenCalledTimes(2);
    });

    it('keeps the address of a delivery', async () => {
      const dto = { ...baseDto(), deliveryChannel: 'DELIVERY' } as const;

      const saved = await svc.create(dto, buyer());

      expect(saved.deliveryChannel).toBe('DELIVERY');
      expect(saved.buyerAddress).toBe(dto.address);
    });

    it('refuses the order of an account that did not confirm its email', async () => {
      const dto = baseDto();

      await expect(
        svc.create(dto, buyer({ emailVerified: false })),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        svc.create(dto, buyer({ emailVerified: false })),
      ).rejects.toThrow('Confirma tu correo para poder pedir');
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('refuses a product that does not exist', async () => {
      const dto = baseDto();
      products.find.mockResolvedValue([]);

      await expect(svc.create(dto, buyer())).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await expect(svc.create(dto, buyer())).rejects.toThrow(
        'El producto no existe',
      );
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('refuses a hidden product: it is not in the menu', async () => {
      const dto = baseDto();
      products.find.mockResolvedValue([product({ visibility: 'HIDDEN' })]);

      await expect(svc.create(dto, buyer())).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('refuses an exhausted product', async () => {
      const dto = baseDto();
      products.find.mockResolvedValue([product({ visibility: 'SOLD_OUT' })]);

      await expect(svc.create(dto, buyer())).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(svc.create(dto, buyer())).rejects.toThrow(
        'Este producto está agotado',
      );
      expect(manager.save).not.toHaveBeenCalled();
    });

    describe('the notice to the team of the business', () => {
      it('warns the team with the name of the buyer and the total', async () => {
        const dto = baseDto();
        webpush.sendToBusiness.mockResolvedValue({
          delivered: 1,
          removed: 0,
          skipped: 0,
        });

        await svc.create(dto, buyer());

        expect(webpush.sendToBusiness).toHaveBeenCalledTimes(1);
        expect(webpush.sendToBusiness).toHaveBeenCalledWith(
          BUSINESS_ID,
          {
            title: 'Nuevo pedido',
            body: `Bruno · ${2 * 35}`,
            tag: `order-${ORDER_ID}`,
            url: '/admin/orders',
          },
          { orderId: ORDER_ID },
        );
      });

      it('warns the team after the order is written, never inside the transaction', async () => {
        // The notice goes out when the order is already committed: a push
        // inside the transaction would warn about an order that maybe does
        // not exist.
        const steps: string[] = [];
        dataSource.transaction.mockImplementation(async (work: any) => {
          steps.push('transaction');
          return work(manager);
        });
        webpush.sendToBusiness.mockImplementation(async () => {
          steps.push('push');
          return { delivered: 1, removed: 0, skipped: 0 };
        });

        await svc.create(baseDto(), buyer());

        expect(steps).toEqual(['transaction', 'push']);
      });

      it('does not break the order when the notice fails', async () => {
        const dto = baseDto();
        webpush.sendToBusiness.mockRejectedValue(
          new Error('VAPID not configured'),
        );

        const saved = await svc.create(dto, buyer());

        expect(saved.buyerName).toBe(dto.name);
        expect(saved.total).toBe(70);
        // The notice is not awaited: its failure is logged a tick later.
        await new Promise((resolve) => setImmediate(resolve));
        expect(errorSpy).toHaveBeenCalled();
      });

      it('does not make the buyer wait for the notice', async () => {
        // The push service is out of the buyer's way: the order is
        // answered as soon as it is written, and the notice goes out on its
        // own.
        let releasePush: () => void = () => {};
        webpush.sendToBusiness.mockImplementation(
          () =>
            new Promise((resolve) => {
              releasePush = () => resolve({ delivered: 1, removed: 0, skipped: 0 });
            }),
        );

        const saved = await svc.create(baseDto(), buyer());

        expect(saved.id).toBe(ORDER_ID);
        expect(webpush.sendToBusiness).toHaveBeenCalledTimes(1);
        releasePush();
        await new Promise((resolve) => setImmediate(resolve));
      });
    });
  });

  describe('listMine', () => {
    it('returns the orders of the buyer of the session, newest first', async () => {
      const rows = [order(), order({ id: 'other' })];
      orders.find.mockResolvedValue(rows);

      const result = await svc.listMine(BUYER_ID);

      expect(orders.find).toHaveBeenCalledWith({
        where: { buyerId: BUYER_ID },
        order: { createdAt: 'DESC' },
        relations: { items: true },
      });
      expect(result).toHaveLength(2);
      expect(result[0].items).toHaveLength(1);
      expect(result[0].total).toBe(70);
    });
  });

  describe('listByProduct', () => {
    it('returns the orders that contain the product for the staff of the business', async () => {
      const rows = [order()];
      products.findOne.mockResolvedValue(product());
      const builder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(rows),
      };
      orders.createQueryBuilder.mockReturnValue(builder);

      const result = await svc.listByProduct(PRODUCT_ID, owner());

      expect(builder.where).toHaveBeenCalledWith(
        'item."productId" = :productId',
        { productId: PRODUCT_ID },
      );
      expect(result).toHaveLength(1);
      expect(result[0].items).toHaveLength(1);
    });

    it('does not use "order" as the alias of the query', async () => {
      // `order` is a reserved word in SQL: with that alias the query fails
      // with "syntax error at or near order" and the route answers 500.
      // The specs with a mocked builder cannot see it, so the alias is
      // pinned here.
      const rows = [order()];
      products.findOne.mockResolvedValue(product());
      const builder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(rows),
      };
      orders.createQueryBuilder.mockReturnValue(builder);

      await svc.listByProduct(PRODUCT_ID, owner());

      expect(orders.createQueryBuilder).toHaveBeenCalledWith('o');
      expect(builder.leftJoinAndSelect).toHaveBeenCalledWith('o.items', 'item');
      expect(builder.andWhere).toHaveBeenCalledWith(
        'o."businessId" = :businessId',
        { businessId: BUSINESS_ID },
      );
      expect(builder.orderBy).toHaveBeenCalledWith('o."createdAt"', 'DESC');
    });

    it('lets an employee of the business see a product published by somebody else', async () => {
      // The boundary is the business, not the publisher of the product.
      products.findOne.mockResolvedValue(
        product({ createdBy: { id: 'other-user', businessId: BUSINESS_ID } }),
      );
      const builder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([order()]),
      };
      orders.createQueryBuilder.mockReturnValue(builder);

      const result = await svc.listByProduct(PRODUCT_ID, employee());

      expect(result).toHaveLength(1);
    });

    it('refuses the product of somebody else', async () => {
      products.findOne.mockResolvedValue(product());

      await expect(
        svc.listByProduct(PRODUCT_ID, outsider()),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('listBusiness', () => {
    it('lists every order of the business, newest first', async () => {
      const rows = [order(), order({ id: 'other' })];
      orders.find.mockResolvedValue(rows);

      const result = await svc.listBusiness(employee());

      expect(orders.find).toHaveBeenCalledWith({
        where: { businessId: BUSINESS_ID },
        order: { createdAt: 'DESC' },
        relations: { items: true },
      });
      expect(result).toHaveLength(2);
      expect(result[0].total).toBe(70);
    });

    it('filters by the state, the payment, the channel and the dates', async () => {
      orders.find.mockResolvedValue([]);

      await svc.listBusiness(owner(), {
        status: 'LISTO',
        paymentStatus: 'PAID',
        deliveryChannel: 'PICKUP',
        from: '2026-01-01',
        to: '2026-01-31',
      });

      expect(orders.find).toHaveBeenCalledWith({
        where: {
          businessId: BUSINESS_ID,
          status: 'LISTO',
          paymentStatus: 'PAID',
          deliveryChannel: 'PICKUP',
          createdAt: Between(
            new Date('2026-01-01T00:00:00.000-05:00'),
            new Date('2026-01-31T23:59:59.999-05:00'),
          ),
        },
        order: { createdAt: 'DESC' },
        relations: { items: true },
      });
    });

    it('filters by the oldest day alone', async () => {
      orders.find.mockResolvedValue([]);

      await svc.listBusiness(owner(), { from: '2026-01-01' });

      expect(orders.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            businessId: BUSINESS_ID,
            createdAt: MoreThanOrEqual(
              new Date('2026-01-01T00:00:00.000-05:00'),
            ),
          }),
        }),
      );
    });

    it('filters by the newest day alone', async () => {
      orders.find.mockResolvedValue([]);

      await svc.listBusiness(owner(), { to: '2026-01-31' });

      expect(orders.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            businessId: BUSINESS_ID,
            createdAt: LessThanOrEqual(
              new Date('2026-01-31T23:59:59.999-05:00'),
            ),
          }),
        }),
      );
    });

    it('does not filter by the author of the order', async () => {
      // The board is the board of the business: the orders of the products
      // published by somebody else are part of it.
      orders.find.mockResolvedValue([]);

      await svc.listBusiness(employee());

      const where = (orders.find.mock.calls[0][0] as any).where;
      expect(Object.keys(where)).toEqual(['businessId']);
      expect(where).not.toHaveProperty('buyerId');
      expect(where).not.toHaveProperty('createdById');
    });

    it('never shows the orders of another business', async () => {
      orders.find.mockResolvedValue([]);

      await svc.listBusiness(outsider());

      expect(orders.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ businessId: OTHER_BUSINESS_ID }),
        }),
      );
    });
  });

  describe('listRecentSince', () => {
    it('asks only for the orders of the business, newest first', async () => {
      orders.find.mockResolvedValue([]);

      await svc.listRecentSince(employee());

      expect(orders.find).toHaveBeenCalledWith({
        where: { businessId: BUSINESS_ID },
        order: { createdAt: 'DESC' },
        relations: { items: true },
        take: 20,
      });
    });

    it('asks only for the orders that appeared after the moment', async () => {
      orders.find.mockResolvedValue([]);
      const since = new Date('2026-01-01T10:00:00.000Z');

      await svc.listRecentSince(owner(), since);

      // The column of the moment is a timestamp without timezone and it
      // stores the moment in UTC, so the window is compared as the moment
      // written in UTC: the timezone of the server would move it five
      // hours and the orders of the morning would answer as if they had
      // arrived in the afternoon.
      expect(orders.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            businessId: BUSINESS_ID,
            createdAt: MoreThan('2026-01-01 10:00:00.000'),
          },
        }),
      );
    });

    it('answers a light view: no address, no note, no lines', async () => {
      // The driver reads the naive column as a moment of the server, so
      // the row arrives as the local reading of the column.
      const createdAt = new Date('2026-01-01T10:00:00');
      orders.find.mockResolvedValue([
        {
          ...order(),
          buyerName: 'Ana',
          buyerPhone: '999888777',
          buyerAddress: 'Av. Siempre Viva 742',
          buyerNote: 'Sin azúcar',
          createdAt,
        },
      ]);

      const result = await svc.listRecentSince(employee());

      expect(Object.keys(result[0]).sort()).toEqual([
        'buyerName',
        'buyerPhone',
        'createdAt',
        'deliveryChannel',
        'id',
        'paymentMethod',
        'paymentStatus',
        'status',
        'total',
      ]);
      expect(result[0]).toEqual({
        id: ORDER_ID,
        buyerName: 'Ana',
        buyerPhone: '999888777',
        total: 70,
        status: 'PENDIENTE',
        deliveryChannel: 'DELIVERY',
        paymentMethod: 'CASH',
        paymentStatus: 'PENDING',
        createdAt: new Date('2026-01-01T10:00:00.000Z'),
      });
      expect(result[0].createdAt.toISOString()).toBe(
        '2026-01-01T10:00:00.000Z',
      );
    });

    it('answers the moment the order arrived, not the local reading of the column', async () => {
      // The column stores the moment in UTC and the driver reads it as a
      // moment of the server (Lima, five hours ahead). The answer corrects
      // the reading: the alert says when the order really arrived.
      const createdAt = new Date('2026-01-01T10:00:00');
      orders.find.mockResolvedValue([{ ...order(), createdAt }]);

      const result = await svc.listRecentSince(employee());

      expect(result[0].createdAt.toISOString()).toBe('2026-01-01T10:00:00.000Z');
    });

    it('never shows the orders of another business', async () => {
      orders.find.mockResolvedValue([]);

      await svc.listRecentSince(outsider());

      expect(orders.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ businessId: OTHER_BUSINESS_ID }),
        }),
      );
    });
  });

  describe('updatePayment', () => {
    it('marks the order as paid and seals the moment', async () => {
      orders.findOne.mockResolvedValue(order());
      orders.save.mockImplementation(async (o: any) => o);

      const saved = await svc.updatePayment(ORDER_ID, 'PAID', employee());

      expect(saved.paymentStatus).toBe('PAID');
      expect(saved.paidAt).toBeInstanceOf(Date);
      expect(orders.save).toHaveBeenCalledTimes(1);
    });

    it('takes the payment back to pending and drops the moment', async () => {
      orders.findOne.mockResolvedValue(
        order({ paymentStatus: 'PAID', paidAt: new Date() }),
      );
      orders.save.mockImplementation(async (o: any) => o);

      const saved = await svc.updatePayment(ORDER_ID, 'PENDING', employee());

      expect(saved.paymentStatus).toBe('PENDING');
      expect(saved.paidAt).toBeNull();
    });

    it('refuses the order of another business', async () => {
      orders.findOne.mockResolvedValue(order({ businessId: OTHER_BUSINESS_ID }));

      await expect(
        svc.updatePayment(ORDER_ID, 'PAID', owner()),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(orders.save).not.toHaveBeenCalled();
    });

    it('refuses an order that does not exist', async () => {
      orders.findOne.mockResolvedValue(null);

      await expect(
        svc.updatePayment(ORDER_ID, 'PAID', employee()),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('updateStatus (LISTO push hooks)', () => {
    it('sends one push to the buyer device with the expected payload', async () => {
      orders.findOne.mockResolvedValue(order());
      orders.save.mockImplementation(async (o: any) => o);
      webpush.sendToDevice.mockResolvedValue({ delivered: 1, removed: 0 });

      const saved = await svc.updateStatus(ORDER_ID, 'LISTO', owner());

      expect(saved.status).toBe('LISTO');
      expect(webpush.sendToDevice).toHaveBeenCalledTimes(1);
      expect(webpush.sendToDevice).toHaveBeenCalledWith(
        DEVICE_ID,
        {
          title: 'Tu pedido está listo',
          body: 'Recoge tu pedido de Pan de chocolate',
          tag: `order-${ORDER_ID}`,
        },
        { orderId: ORDER_ID },
      );
    });

    it('lists the products when the order has more than one', async () => {
      orders.findOne.mockResolvedValue(
        order({
          items: [
            orderItem(),
            orderItem({
              id: 'other-item',
              productId: OTHER_PRODUCT_ID,
              productName: 'Torta de chocolate',
            }),
          ],
        }),
      );
      orders.save.mockImplementation(async (o: any) => o);
      webpush.sendToDevice.mockResolvedValue({ delivered: 1, removed: 0 });

      await svc.updateStatus(ORDER_ID, 'LISTO', owner());

      expect(webpush.sendToDevice).toHaveBeenCalledWith(
        DEVICE_ID,
        expect.objectContaining({
          body: 'Recoge tu pedido de Pan de chocolate, Torta de chocolate',
        }),
        { orderId: ORDER_ID },
      );
    });

    it('lets an employee of the business move an order published by somebody else', async () => {
      // The order belongs to the business, not to the publisher of the
      // product: any employee of the business can move it.
      orders.findOne.mockResolvedValue(order());
      orders.save.mockImplementation(async (o: any) => o);

      const saved = await svc.updateStatus(ORDER_ID, 'LISTO', employee());

      expect(saved.status).toBe('LISTO');
    });

    it('refuses to move the order of another business', async () => {
      orders.findOne.mockResolvedValue(
        order({ businessId: OTHER_BUSINESS_ID }),
      );

      await expect(
        svc.updateStatus(ORDER_ID, 'LISTO', owner()),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(orders.save).not.toHaveBeenCalled();
    });

    it('marks the reserved units as delivered when the order is delivered', async () => {
      orders.findOne.mockResolvedValue(order({ status: 'LISTO' }));
      orders.save.mockImplementation(async (o: any) => o);

      await svc.updateStatus(ORDER_ID, 'ENTREGADO', owner());

      expect(stock.markDelivered).toHaveBeenCalledWith(ORDER_ID);
    });

    it('does NOT call webpush on ENTREGADO transition', async () => {
      orders.findOne.mockResolvedValue(order({ status: 'LISTO' }));
      orders.save.mockImplementation(async (o: any) => o);

      const saved = await svc.updateStatus(ORDER_ID, 'ENTREGADO', owner());

      expect(saved.status).toBe('ENTREGADO');
      expect(webpush.sendToDevice).not.toHaveBeenCalled();
    });

    it('when sendToDevice rejects, updateStatus still returns the saved order', async () => {
      orders.findOne.mockResolvedValue(order());
      orders.save.mockImplementation(async (o: any) => o);
      webpush.sendToDevice.mockRejectedValue(new Error('VAPID not configured'));

      const saved = await svc.updateStatus(ORDER_ID, 'LISTO', owner());

      expect(saved.status).toBe('LISTO');
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining(`push notify failed for order ${ORDER_ID}`),
      );
    });

    it('does NOT push when the order has no device', async () => {
      // An order without a device is still an order: there is simply nobody
      // to notify.
      orders.findOne.mockResolvedValue(order({ buyerDeviceId: null }));
      orders.save.mockImplementation(async (o: any) => o);

      const saved = await svc.updateStatus(ORDER_ID, 'LISTO', owner());

      expect(saved.status).toBe('LISTO');
      expect(webpush.sendToDevice).not.toHaveBeenCalled();
    });
  });
});
