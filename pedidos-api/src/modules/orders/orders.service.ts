import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Between,
  DataSource,
  LessThanOrEqual,
  MoreThanOrEqual,
  Repository,
} from 'typeorm';
import { Order } from './order.entity';
import { Product } from '../products/product.entity';
import { StockService } from '../production/stock.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { WebpushService } from '../push/webpush.service';

/**
 * How the order is delivered.
 *
 * It is an axis of its own: `PICKUP` (recojo en tienda) and `DELIVERY` (a
 * domicilio) are ways of delivering, never ways of paying.
 */
export type DeliveryChannel = 'DELIVERY' | 'PICKUP';

/**
 * How the order is paid.
 *
 * `YAPE` is a way to pay (like cash), never a way of delivering: the
 * business confirms the payment by hand, because there is no public
 * commerce API for Yape.
 */
export type PaymentMethod = 'YAPE' | 'CASH';

/** What the business knows about the payment of the order. */
export type PaymentStatus = 'PENDING' | 'PAID';

/**
 * The filters of the board of the business.
 *
 * Every one of them is optional: an empty filter is the whole board.
 */
export interface BusinessOrderFilters {
  /** The preparation/delivery state of the order. */
  status?: 'PENDIENTE' | 'LISTO' | 'ENTREGADO';
  /** What the business knows about the payment. */
  paymentStatus?: PaymentStatus;
  /** Where the order is delivered. */
  deliveryChannel?: DeliveryChannel;
  /** The oldest day of the board (inclusive), as `YYYY-MM-DD`. */
  from?: string;
  /** The newest day of the board (inclusive), as `YYYY-MM-DD`. */
  to?: string;
}

/**
 * The buyer of the session.
 *
 * The account comes from the guard, not from the body: the buyer cannot ask
 * for an order in the name of somebody else.
 */
export interface BuyerIdentity {
  /** The id of the account of the session. */
  id: string;
  /** Whether the account confirmed its email. */
  emailVerified: boolean;
}

/**
 * The staff of the session.
 *
 * The business is what gives access to the orders: every member of the
 * business sees the orders of the business, not only the ones of the
 * products they published themselves.
 */
export interface StaffIdentity {
  /** The id of the account of the session. */
  id: string;
  /** The business the staff belongs to. */
  businessId: string;
}

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);
  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    private readonly webpush: WebpushService,
    private readonly stock: StockService,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Places the order of the buyer of the session.
   *
   * The snapshot of the buyer is what the request carried, not the profile of
   * the account: the order is a record of what was asked for that day.
   */
  async create(dto: CreateOrderDto, buyer: BuyerIdentity): Promise<Order> {
    // A confirmed email is what keeps the accounts of rubbish out: the
    // buyer can browse the catalog without it, but ordering needs it.
    if (!buyer.emailVerified) {
      throw new ForbiddenException('Confirma tu correo para poder pedir');
    }

    // The creator of the product is loaded with its business: the order
    // belongs to that business, and that is what gives the staff access to
    // it later.
    const product = await this.products.findOne({
      where: { id: dto.productId },
      relations: { createdBy: true, recipe: true },
    });
    if (!product) {
      throw new NotFoundException('El producto no existe');
    }

    // A hidden product is not in the menu and an exhausted one is sold out:
    // neither of them can be ordered.
    if (product.visibility === 'HIDDEN') {
      throw new NotFoundException('El producto no existe');
    }
    if (product.visibility === 'SOLD_OUT') {
      throw new BadRequestException('Este producto está agotado');
    }

    const deliveryChannel: DeliveryChannel = dto.deliveryChannel ?? 'DELIVERY';
    const paymentMethod: PaymentMethod = dto.paymentMethod ?? 'CASH';

    // A delivery needs an address; a pickup in the store does not. The
    // address is the snapshot of the buyer, so a pickup keeps it empty
    // instead of storing a place where nobody is going to show up.
    const address = (dto.address ?? '').trim();
    if (deliveryChannel === 'DELIVERY' && address.length === 0) {
      throw new BadRequestException(
        'La dirección es obligatoria para la entrega a domicilio',
      );
    }

    const order = this.orders.create({
      productId: dto.productId,
      businessId: product.createdBy.businessId,
      buyerId: buyer.id,
      buyerName: dto.name,
      buyerPhone: dto.phone,
      buyerAddress: deliveryChannel === 'DELIVERY' ? address : '',
      buyerNote: dto.note ?? null,
      buyerDeviceId: dto.buyerDeviceId ?? null,
      quantity: dto.quantity,
      status: 'PENDIENTE',
      deliveryChannel,
      paymentMethod,
      paymentStatus: 'PENDING',
      paidAt: null,
      // The snapshot of what the buyer was offered: the catalog price moves
      // with the recipe, but the price of an order already placed does not.
      unitPrice: product.price,
      productName: product.name,
    });

    // A product with stock control is sold with the units of its
    // production: the order and the units it takes are written together
    // or not at all, so an order never exists without the stock it
    // reserved.
    if (!product.stockTracked) {
      return this.orders.save(order);
    }
    return this.dataSource.transaction(async (manager) => {
      const saved = await manager.save(Order, order);
      await this.stock.reserve(manager, saved.id, product.id, dto.quantity);
      return saved;
    });
  }

  /**
   * The orders of the buyer of the session, newest first.
   *
   * The filter is the account of the request: nobody sees the orders of
   * somebody else.
   */
  async listMine(buyerId: string): Promise<Order[]> {
    return this.orders.find({
      where: { buyerId },
      order: { createdAt: 'DESC' },
      relations: { product: true },
    });
  }

  async listByProduct(
    productId: string,
    staff: StaffIdentity,
  ): Promise<Order[]> {
    const product = await this.products.findOne({
      where: { id: productId },
      relations: { createdBy: true },
    });
    if (!product) {
      throw new NotFoundException(`product ${productId} not found`);
    }
    // The boundary is the business, not the publisher: an employee of the
    // business sees the orders of the products of the business, published by
    // somebody else included.
    if (product.createdBy.businessId !== staff.businessId) {
      throw new ForbiddenException('not a member of this business');
    }
    return this.orders.find({
      where: { productId },
      order: { createdAt: 'DESC' },
      relations: { product: true },
    });
  }

  /**
   * The board of the business: every order of the business, newest first.
   *
   * The staff of the business see all of them, not only the ones of the
   * products they published themselves. The filters narrow the board: an
   * empty filter is the whole board.
   */
  async listBusiness(
    staff: StaffIdentity,
    filters: BusinessOrderFilters = {},
  ): Promise<Order[]> {
    const where: Record<string, unknown> = { businessId: staff.businessId };
    if (filters.status) {
      where.status = filters.status;
    }
    if (filters.paymentStatus) {
      where.paymentStatus = filters.paymentStatus;
    }
    if (filters.deliveryChannel) {
      where.deliveryChannel = filters.deliveryChannel;
    }
    if (filters.from || filters.to) {
      // The bounds are days, and the board is ordered by the moment the order
      // was placed. The days are read in Lima, the timezone the business
      // works in, so "today" is the same day for the shop and for the API.
      const from = filters.from
        ? this.limaDayStart(filters.from)
        : undefined;
      const to = filters.to ? this.limaDayEnd(filters.to) : undefined;
      if (from && to) {
        where.createdAt = Between(from, to);
      } else if (from) {
        where.createdAt = MoreThanOrEqual(from);
      } else if (to) {
        where.createdAt = LessThanOrEqual(to);
      }
    }
    return this.orders.find({
      where,
      order: { createdAt: 'DESC' },
      relations: { product: true },
    });
  }

  /**
   * The first instant of a day of the calendar of Lima.
   *
   * The board filters by day and the shop lives in Lima: reading the day in
   * UTC would put the orders of the evening of the previous day outside the
   * range the staff asked for.
   */
  private limaDayStart(day: string): Date {
    return new Date(`${day}T00:00:00.000-05:00`);
  }

  /** The last instant of a day of the calendar of Lima. */
  private limaDayEnd(day: string): Date {
    return new Date(`${day}T23:59:59.999-05:00`);
  }

  /**
   * Confirms (or unconfirms) the payment of an order.
   *
   * The business confirms the payment by hand: there is no public commerce
   * API for Yape, so the person who saw the money arrive is the one who
   * marks the order as paid. The moment is sealed by the server.
   */
  async updatePayment(
    orderId: string,
    paymentStatus: PaymentStatus,
    staff: StaffIdentity,
  ): Promise<Order> {
    const order = await this.orders.findOne({ where: { id: orderId } });
    if (!order) {
      throw new NotFoundException(`order ${orderId} not found`);
    }
    if (order.businessId !== staff.businessId) {
      throw new ForbiddenException('not a member of this business');
    }

    order.paymentStatus = paymentStatus;
    // The date is the server's: the client never says when it was paid.
    order.paidAt = paymentStatus === 'PAID' ? new Date() : null;
    return this.orders.save(order);
  }

  async updateStatus(
    orderId: string,
    newStatus: 'LISTO' | 'ENTREGADO',
    staff: StaffIdentity,
  ): Promise<Order> {
    const order = await this.orders.findOne({
      where: { id: orderId },
      relations: { product: true },
    });
    if (!order) {
      throw new NotFoundException(`order ${orderId} not found`);
    }
    // The boundary is the business: any employee of the business can move
    // any order of the business, published by somebody else included.
    if (order.businessId !== staff.businessId) {
      throw new ForbiddenException('not a member of this business');
    }

    const current = order.status;
    const requested = newStatus as 'PENDIENTE' | 'LISTO' | 'ENTREGADO';
    if (current === 'ENTREGADO') {
      throw new BadRequestException('order already delivered');
    }
    if (current === 'PENDIENTE' && requested === 'ENTREGADO') {
      throw new BadRequestException(
        'must transition PENDIENTE → LISTO before ENTREGADO',
      );
    }
    if (current === 'LISTO' && requested === 'PENDIENTE') {
      throw new BadRequestException('cannot revert status');
    }

    order.status = requested;
    const saved = await this.orders.save(order);

    // The units of the order were sold: they were not available since the
    // order was placed, but the panel tells apart what is reserved from
    // what is already gone.
    if (saved.status === 'ENTREGADO') {
      await this.stock.markDelivered(saved.id);
    }
    if (saved.status === 'LISTO' && saved.buyerDeviceId) {
      try {
        await this.webpush.sendToDevice(
          saved.buyerDeviceId,
          {
            title: 'Tu pedido está listo',
            body: `Recoge tu pedido de ${saved.product.name}`,
            tag: `order-${saved.id}`,
          },
          { orderId: saved.id },
        );
      } catch (err) {
        this.logger.error(
          `push notify failed for order ${saved.id}: ${(err as Error).message}`,
        );
      }
    }

    return saved;
  }
}
