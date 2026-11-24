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
  In,
  LessThanOrEqual,
  MoreThan,
  MoreThanOrEqual,
  Repository,
} from 'typeorm';
import { Order } from './order.entity';
import { OrderItem } from './order-item.entity';
import { limaDayEnd, limaDayStart } from '../../common/lima-day';
import { Product } from '../products/product.entity';
import { StockService } from '../production/stock.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { WebpushService } from '../push/webpush.service';

/**
 * How the order is delivered.
 *
 * It is an axis of its own: `PICKUP` (recojo en tienda) and `DELIVERY`
 * (a domicilio) are ways of delivering, never ways of paying.
 */
export type DeliveryChannel = 'DELIVERY' | 'PICKUP';

/**
 * How the order is paid.
 *
 * `YAPE` is a way of paying (like cash), never a way of delivering: the
 * business confirms the payment by hand, because there is no public
 * commerce API for Yape.
 */
export type PaymentMethod = 'YAPE' | 'CASH';

/** What the business knows about the payment of the order. */
export type PaymentStatus = 'PENDING' | 'PAID';

/**
 * One line of the order: a product and how many of it.
 *
 * The price and the name are the snapshot of the day of the purchase: the
 * catalog can be repriced later, and the order does not change.
 */
export interface OrderItemView {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
}

/**
 * The order as the API returns it.
 *
 * An order is a purchase: the lines say what was bought and the total says
 * what it cost. The total is **derived** from the lines, never stored: a
 * column that holds the total is a column that ends up lying.
 */
export interface OrderView {
  id: string;
  businessId: string;
  buyerId: string | null;
  buyerName: string;
  buyerPhone: string;
  buyerAddress: string;
  buyerNote: string | null;
  buyerDeviceId: string | null;
  deliveryChannel: DeliveryChannel;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paidAt: Date | null;
  status: 'PENDIENTE' | 'LISTO' | 'ENTREGADO';
  items: OrderItemView[];
  total: number;
  createdAt: Date;
}

/**
 * An order as the alert of a new order reads it.
 *
 * It is light on purpose: the alert only says who bought and how much, and
 * the alert asks for these orders every few seconds. The address, the note
 * and the lines stay in the board, where somebody is reading them.
 */
export interface RecentOrderView {
  id: string;
  buyerName: string;
  buyerPhone: string;
  total: number;
  status: 'PENDIENTE' | 'LISTO' | 'ENTREGADO';
  deliveryChannel: DeliveryChannel;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  createdAt: Date;
}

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

/** The most units of one product in one order. */
const MAX_UNITS_PER_PRODUCT = 10;

/** The most products (lines) in one order. */
const MAX_PRODUCTS_IN_CART = 20;

/**
 * The most orders the alert of a new order reads at once.
 *
 * The alert asks for the orders that appeared since the last look: they are
 * one or two, and the cap is the net that keeps a wrong moment from
 * answering with the whole history of the business.
 */
const RECENT_ORDERS_LIMIT = 20;

/**
 * The moment in the convention of the column.
 *
 * The column of the moment of an order is a timestamp without timezone and
 * it stores the moment in UTC. A Date that travels to the database is
 * written with the timezone of the server (Lima), so a window asked in UTC
 * would be compared five hours off: the orders of the morning would answer
 * as if they had arrived in the afternoon. The comparison is made with the
 * moment written in UTC, in text: the database reads it as a naive
 * timestamp and compares it with the column as it is.
 */
function utcNaive(moment: Date): string {
  return moment.toISOString().replace('T', ' ').replace('Z', '');
}

/**
 * The moment of the order as the instant it really happened.
 *
 * The column stores the moment in UTC and the database driver reads it as
 * a moment of the server (Lima), five hours ahead. The board of the
 * business shows it that way; this read corrects it, so the alert says
 * when the order really arrived.
 */
function utcInstant(moment: Date): Date {
  return new Date(moment.getTime() - moment.getTimezoneOffset() * 60_000);
}

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);
  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly orderItems: Repository<OrderItem>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    private readonly webpush: WebpushService,
    private readonly stock: StockService,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Places the order of the buyer of the session.
   *
   * The order is a **purchase**: the lines of the cart, the data of the
   * buyer and how the purchase is delivered and paid. The price of each
   * line comes from the product, not from the request: the client never
   * says what a product costs.
   *
   * Everything is written together or not at all: the order, its lines and
   * the units it reserves. If one line has no stock, there is no order.
   */
  async create(dto: CreateOrderDto, buyer: BuyerIdentity): Promise<OrderView> {
    // A confirmed email is what keeps the accounts of rubbish out: the
    // buyer can browse the catalog without it, but ordering needs it.
    if (!buyer.emailVerified) {
      throw new ForbiddenException('Confirma tu correo para poder pedir');
    }

    const lines = this.mergeLines(dto.items);

    const products = await this.products.find({
      where: { id: In(lines.map((line) => line.productId)) },
      relations: { createdBy: true, recipe: true },
    });
    const byId = new Map(products.map((product) => [product.id, product]));

    // Every line is checked against the catalog of the day: the product has
    // to exist, it has to be in the menu and it has to be available.
    for (const line of lines) {
      const product = byId.get(line.productId);
      if (!product) {
        throw new NotFoundException('El producto no existe');
      }
      // A hidden product is not in the menu and an exhausted one is sold
      // out: neither of them can be ordered.
      if (product.visibility === 'HIDDEN') {
        throw new NotFoundException('El producto no existe');
      }
      if (product.visibility === 'SOLD_OUT') {
        throw new BadRequestException('Este producto está agotado');
      }
    }

    // The purchase belongs to one business: the staff of the business see
    // the orders of the business, and a cart cannot mix two of them.
    const businessIds = new Set(
      products.map((product) => product.createdBy.businessId),
    );
    if (businessIds.size > 1) {
      throw new BadRequestException(
        'Los productos del carrito son de negocios distintos',
      );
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
      businessId: [...businessIds][0],
      buyerId: buyer.id,
      buyerName: dto.name,
      buyerPhone: dto.phone,
      buyerAddress: deliveryChannel === 'DELIVERY' ? address : '',
      buyerNote: dto.note ?? null,
      buyerDeviceId: dto.buyerDeviceId ?? null,
      status: 'PENDIENTE',
      deliveryChannel,
      paymentMethod,
      paymentStatus: 'PENDING',
      paidAt: null,
    });

    // The snapshot of what the buyer was offered: the catalog price moves
    // with the recipe, but the price of an order already placed does not.
    const items = lines.map((line, index) => {
      const product = byId.get(line.productId)!;
      return this.orderItems.create({
        orderId: '',
        productId: product.id,
        // The place of the line in the cart: the first product the buyer
        // added is the first line.
        position: index,
        quantity: line.quantity,
        unitPrice: product.price,
        productName: product.name,
      });
    });

    // The order and its lines and the units they reserve are written
    // together or not at all, so an order never exists without the stock it
    // reserved.
    const { orderSaved, saved: linesSaved } = await this.dataSource.transaction(
      async (manager) => {
        const orderSaved = await manager.save(Order, order);
        const itemsSaved = items.map((item) => {
          item.orderId = orderSaved.id;
          return item;
        });
        const saved = await manager.save(OrderItem, itemsSaved);
        // The units are taken in a fixed order (by product): two carts with
        // the same products in a different order would lock the batches in
        // opposite order and could wait for each other forever.
        //
        // Every line reserves: every product is sold from its production, so
        // there is no product that is sold without taking units.
        const lines = [...saved].sort((a, b) =>
          a.productId.localeCompare(b.productId),
        );
        for (const item of lines) {
          // The product is sold with the units of its production: the order
          // and the units it takes are written together or not at all.
          await this.stock.reserve(
            manager,
            orderSaved.id,
            item.productId,
            item.quantity,
          );
        }
        return { orderSaved, saved };
      },
    );

    const view = this.toView({
      ...order,
      id: orderSaved.id,
      items: linesSaved,
    });

    // The notice to the team goes out when the order is already written:
    // the panel warns about it too, and the team has to hear about it even
    // with the panel closed. It never breaks the order.
    //
    // It is not awaited: the buyer must not wait for the push service, and
    // a push service that hangs must not hang the order.
    void this.notifyBusiness(view);

    return view;
  }

  /**
   * Warns the team of the business about a new order.
   *
   * The notice says who bought and how much: the same two things the panel
   * says. It is a courtesy, so a push that fails is logged and the order
   * goes on as if the notice had gone out.
   */
  private async notifyBusiness(view: OrderView): Promise<void> {
    try {
      await this.webpush.sendToBusiness(
        view.businessId,
        {
          title: 'Nuevo pedido',
          body: `${view.buyerName} · ${view.total}`,
          tag: `order-${view.id}`,
          // The notification of the team opens the board of the business,
          // not the public view: the person who hears it works there.
          url: '/admin/orders',
        },
        { orderId: view.id },
      );
    } catch (err) {
      this.logger.error(
        `push notify of the new order ${view.id} failed: ${(err as Error).message}`,
      );
    }
  }

  /**
   * The lines of the cart, merged by product.
   *
   * Two lines of the same product are one purchase of that product: the
   * cart is keyed by product, so the sum is what the buyer asked for. The
   * limit of units applies to the merged quantity, not to each line.
   *
   * The limits are checked here and not in the DTO: the pipe answers with
   * the path of the field (`items.0.…`), and the message the buyer reads
   * has to be a clean sentence.
   */
  private mergeLines(
    items: CreateOrderDto['items'],
  ): { productId: string; quantity: number }[] {
    if (!items || items.length === 0) {
      throw new BadRequestException('El carrito está vacío');
    }
    if (items.length > MAX_PRODUCTS_IN_CART) {
      throw new BadRequestException(
        `El máximo es de ${MAX_PRODUCTS_IN_CART} productos por pedido`,
      );
    }
    const quantities = new Map<string, number>();
    for (const item of items) {
      const current = quantities.get(item.productId) ?? 0;
      const next = current + item.quantity;
      if (next > MAX_UNITS_PER_PRODUCT) {
        throw new BadRequestException(
          `El máximo es de ${MAX_UNITS_PER_PRODUCT} unidades por pedido`,
        );
      }
      quantities.set(item.productId, next);
    }
    return [...quantities.entries()].map(([productId, quantity]) => ({
      productId,
      quantity,
    }));
  }

  /**
   * The order as the API returns it: the lines and the total.
   *
   * The total is the sum of the lines: it is derived here, not stored, so
   * it cannot drift from what was charged.
   */
  private toView(order: Order): OrderView {
    const items = (order.items ?? [])
      .slice()
      // The lines come back in the order of the cart: the place of the line
      // is what says which one was first.
      .sort((a, b) => a.position - b.position)
      .map((item) => ({
        id: item.id,
        productId: item.productId,
        productName: item.productName,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
      }));
    return {
      id: order.id,
      businessId: order.businessId,
      buyerId: order.buyerId,
      buyerName: order.buyerName,
      buyerPhone: order.buyerPhone,
      buyerAddress: order.buyerAddress,
      buyerNote: order.buyerNote,
      buyerDeviceId: order.buyerDeviceId,
      deliveryChannel: order.deliveryChannel,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      paidAt: order.paidAt,
      status: order.status,
      items,
      total: items.reduce(
        (sum, item) => sum + item.unitPrice * item.quantity,
        0,
      ),
      createdAt: order.createdAt,
    };
  }

  /**
   * The orders of the buyer of the session, newest first.
   *
   * The filter is the account of the request: nobody sees the orders of
   * somebody else.
   */
  async listMine(buyerId: string): Promise<OrderView[]> {
    const rows = await this.orders.find({
      where: { buyerId },
      order: { createdAt: 'DESC' },
      relations: { items: true },
    });
    return rows.map((order) => this.toView(order));
  }

  async listByProduct(
    productId: string,
    staff: StaffIdentity,
  ): Promise<OrderView[]> {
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
    // An order can hold several products, so the orders of a product are
    // the ones that have a line of it.
    //
    // The alias is `o` and not `order`: `order` is a reserved word in SQL and
    // the alias would have to be quoted in every clause of the query.
    const rows = await this.orders
      .createQueryBuilder('o')
      .leftJoinAndSelect('o.items', 'item')
      .where('item."productId" = :productId', { productId })
      .andWhere('o."businessId" = :businessId', {
        businessId: staff.businessId,
      })
      .orderBy('o."createdAt"', 'DESC')
      .getMany();
    return rows.map((order) => this.toView(order));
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
  ): Promise<OrderView[]> {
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
      const from = filters.from ? limaDayStart(filters.from) : undefined;
      const to = filters.to ? limaDayEnd(filters.to) : undefined;
      if (from && to) {
        where.createdAt = Between(from, to);
      } else if (from) {
        where.createdAt = MoreThanOrEqual(from);
      } else if (to) {
        where.createdAt = LessThanOrEqual(to);
      }
    }
    const rows = await this.orders.find({
      where,
      order: { createdAt: 'DESC' },
      relations: { items: true },
    });
    return rows.map((order) => this.toView(order));
  }

  /**
   * The orders of the business that appeared after a moment.
   *
   * The board is filtered: the person at the counter can be looking at the
   * paid orders or at last week, and a brand-new order is not in that
   * list. This read is the one the alert of a new order uses: it has no
   * filters and it only asks for the orders that appeared after the last
   * look, so the panel can warn about the ones it has not seen.
   *
   * The business is the boundary: the orders of the business of the
   * session, never the ones of another one.
   */
  async listRecentSince(
    staff: StaffIdentity,
    since?: Date,
  ): Promise<RecentOrderView[]> {
    const where: Record<string, unknown> = { businessId: staff.businessId };
    if (since) {
      where.createdAt = MoreThan(utcNaive(since));
    }
    const rows = await this.orders.find({
      where,
      order: { createdAt: 'DESC' },
      relations: { items: true },
      take: RECENT_ORDERS_LIMIT,
    });
    return rows.map((order) => this.toRecentView(order));
  }

  /**
   * The light view of an order: who bought, how much and how it is paid.
   *
   * The total is derived from the lines, exactly like in the board: it is
   * never a column of the order.
   */
  private toRecentView(order: Order): RecentOrderView {
    const items = order.items ?? [];
    return {
      id: order.id,
      buyerName: order.buyerName,
      buyerPhone: order.buyerPhone,
      total: items.reduce(
        (sum, item) => sum + item.unitPrice * item.quantity,
        0,
      ),
      status: order.status,
      deliveryChannel: order.deliveryChannel,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      createdAt: utcInstant(order.createdAt),
    };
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
  ): Promise<OrderView> {
    const order = await this.orders.findOne({
      where: { id: orderId },
      relations: { items: true },
    });
    if (!order) {
      throw new NotFoundException(`order ${orderId} not found`);
    }
    if (order.businessId !== staff.businessId) {
      throw new ForbiddenException('not a member of this business');
    }

    order.paymentStatus = paymentStatus;
    // The date is the server's: the client never says when it was paid.
    order.paidAt = paymentStatus === 'PAID' ? new Date() : null;
    const saved = await this.orders.save(order);
    return this.toView(saved);
  }

  async updateStatus(
    orderId: string,
    newStatus: 'LISTO' | 'ENTREGADO',
    staff: StaffIdentity,
  ): Promise<OrderView> {
    const order = await this.orders.findOne({
      where: { id: orderId },
      relations: { items: true },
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
            body: `Recoge tu pedido de ${this.describeItems(saved)}`,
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

    return this.toView(saved);
  }

  /**
   * The products of the order, in one line of text.
   *
   * The push says what is waiting: one product is named, several are
   * listed.
   */
  private describeItems(order: Order): string {
    const items = (order.items ?? [])
      .slice()
      .sort((a, b) => a.position - b.position);
    if (items.length === 0) return 'tu pedido';
    if (items.length === 1) return items[0].productName;
    return items.map((item) => item.productName).join(', ');
  }
}
