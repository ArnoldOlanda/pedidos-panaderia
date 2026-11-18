import { BadRequestException, ForbiddenException, Logger } from '@nestjs/common';
import { NotFoundException } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { WebpushService } from '../push/webpush.service';
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'ORDERS_REPO',
}));

const DEVICE_ID = '11111111-1111-1111-1111-111111111111';
const VENDOR = '22222222-2222-2222-2222-222222222222';
const ORDER_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const PRODUCT_ID = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const BUYER_ID = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

const product = (o: Partial<{ id: string; name: string; createdById: string; closed: boolean; closesAt: Date }> = {}) => ({
  id: PRODUCT_ID,
  name: 'Pan de chocolate',
  createdById: VENDOR,
  closed: false,
  closesAt: new Date(Date.now() + 60 * 60 * 1000),
  ...o,
});

const order = (o: Partial<{
  id: string;
  status: 'PENDIENTE' | 'LISTO' | 'ENTREGADO';
  product: ReturnType<typeof product>;
  buyerId: string | null;
  buyerDeviceId: string | null;
}> = {}) => ({
  id: ORDER_ID,
  status: 'PENDIENTE' as const,
  product: product(),
  buyerId: BUYER_ID,
  buyerDeviceId: DEVICE_ID,
  ...o,
});

const baseDto = () => ({
  productId: PRODUCT_ID,
  quantity: 2,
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

describe('OrdersService', () => {
  let svc: OrdersService;
  const orders = { findOne: jest.fn(), save: jest.fn(), find: jest.fn(), create: jest.fn() };
  const products = { findOne: jest.fn() };
  const webpush = { sendToDevice: jest.fn() };
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    orders.findOne.mockReset();
    orders.save.mockReset();
    orders.find.mockReset();
    orders.create.mockReset();
    products.findOne.mockReset();
    webpush.sendToDevice.mockReset();
    errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    svc = new OrdersService(orders as any, products as any, webpush as any);
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  describe('create', () => {
    it('persists the buyer snapshot and returns the saved order', async () => {
      const dto = baseDto();
      products.findOne.mockResolvedValue(product());
      orders.create.mockImplementation((o: any) => o);
      orders.save.mockImplementation(async (o: any) => o);

      const saved = await svc.create(dto, buyer());

      expect(products.findOne).toHaveBeenCalledWith({ where: { id: dto.productId } });
      expect(orders.create).toHaveBeenCalledWith(
        expect.objectContaining({
          productId: dto.productId,
          buyerId: BUYER_ID,
          buyerName: dto.name,
          buyerPhone: dto.phone,
          buyerAddress: dto.address,
          buyerNote: dto.note,
          buyerDeviceId: dto.buyerDeviceId,
          quantity: dto.quantity,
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

    it('refuses the order of an account that did not confirm its email', async () => {
      const dto = baseDto();
      products.findOne.mockResolvedValue(product());

      await expect(svc.create(dto, buyer({ emailVerified: false }))).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(
        svc.create(dto, buyer({ emailVerified: false })),
      ).rejects.toThrow('Confirma tu correo para poder pedir');
      expect(orders.save).not.toHaveBeenCalled();
    });

    it('refuses a product that does not exist', async () => {
      const dto = baseDto();
      products.findOne.mockResolvedValue(null);

      await expect(svc.create(dto, buyer())).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(orders.save).not.toHaveBeenCalled();
    });

    it('refuses a product that is closed', async () => {
      const dto = baseDto();
      products.findOne.mockResolvedValue(product({ closed: true }));

      await expect(svc.create(dto, buyer())).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(svc.create(dto, buyer())).rejects.toThrow(
        'Este producto ya está cerrado',
      );
      expect(orders.save).not.toHaveBeenCalled();
    });

    it('refuses a product whose closing time already passed', async () => {
      const dto = baseDto();
      products.findOne.mockResolvedValue(
        product({ closesAt: new Date(Date.now() - 1000) }),
      );

      await expect(svc.create(dto, buyer())).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(svc.create(dto, buyer())).rejects.toThrow(
        'El pedido de este producto ya cerró',
      );
      expect(orders.save).not.toHaveBeenCalled();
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
        relations: { product: true },
      });
      expect(result).toEqual(rows);
    });
  });

  describe('listByProduct', () => {
    it('returns the orders of the product for the staff that published it', async () => {
      const rows = [order()];
      products.findOne.mockResolvedValue(product());
      orders.find.mockResolvedValue(rows);

      const result = await svc.listByProduct(PRODUCT_ID, VENDOR);

      expect(orders.find).toHaveBeenCalledWith({
        where: { productId: PRODUCT_ID },
        order: { createdAt: 'DESC' },
        relations: { product: true },
      });
      expect(result).toEqual(rows);
    });

    it('refuses the product of somebody else', async () => {
      products.findOne.mockResolvedValue(product());

      await expect(svc.listByProduct(PRODUCT_ID, BUYER_ID)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });
  });

  describe('updateStatus (LISTO push hooks)', () => {
    it('sends one push to the buyer device with the expected payload', async () => {
      orders.findOne.mockResolvedValue(order());
      orders.save.mockImplementation(async (o: any) => o);
      webpush.sendToDevice.mockResolvedValue({ delivered: 1, removed: 0 });

      const saved = await svc.updateStatus(ORDER_ID, 'LISTO', VENDOR);

      expect(saved.status).toBe('LISTO');
      expect(webpush.sendToDevice).toHaveBeenCalledTimes(1);
      expect(webpush.sendToDevice).toHaveBeenCalledWith(DEVICE_ID, {
        title: 'Tu pedido está listo',
        body: 'Recoge tu pedido de Pan de chocolate',
        tag: `order-${ORDER_ID}`,
      }, { orderId: ORDER_ID });
    });

    it('does NOT call webpush on ENTREGADO transition', async () => {
      orders.findOne.mockResolvedValue(order({ status: 'LISTO' }));
      orders.save.mockImplementation(async (o: any) => o);

      const saved = await svc.updateStatus(ORDER_ID, 'ENTREGADO', VENDOR);

      expect(saved.status).toBe('ENTREGADO');
      expect(webpush.sendToDevice).not.toHaveBeenCalled();
    });

    it('when sendToDevice rejects, updateStatus still returns the saved order', async () => {
      orders.findOne.mockResolvedValue(order());
      orders.save.mockImplementation(async (o: any) => o);
      webpush.sendToDevice.mockRejectedValue(new Error('VAPID not configured'));

      const saved = await svc.updateStatus(ORDER_ID, 'LISTO', VENDOR);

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

      const saved = await svc.updateStatus(ORDER_ID, 'LISTO', VENDOR);

      expect(saved.status).toBe('LISTO');
      expect(webpush.sendToDevice).not.toHaveBeenCalled();
    });
  });
});
