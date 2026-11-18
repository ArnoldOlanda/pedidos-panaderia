import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Order } from './order.entity';
import { Product } from '../products/product.entity';
import { CreateOrderDto } from './dto/create-order.dto';
import { WebpushService } from '../push/webpush.service';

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

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);
  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    private readonly webpush: WebpushService,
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

    const product = await this.products.findOne({ where: { id: dto.productId } });
    if (!product) {
      throw new NotFoundException('El producto no existe');
    }
    if (product.closed) {
      throw new BadRequestException('Este producto ya está cerrado');
    }
    if (product.closesAt.getTime() <= Date.now()) {
      throw new BadRequestException('El pedido de este producto ya cerró');
    }
    const order = this.orders.create({
      productId: dto.productId,
      buyerId: buyer.id,
      buyerName: dto.name,
      buyerPhone: dto.phone,
      buyerAddress: dto.address,
      buyerNote: dto.note ?? null,
      buyerDeviceId: dto.buyerDeviceId ?? null,
      quantity: dto.quantity,
      status: 'PENDIENTE',
    });
    return this.orders.save(order);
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
    requestingUserId: string,
  ): Promise<Order[]> {
    const product = await this.products.findOne({ where: { id: productId } });
    if (!product) {
      throw new NotFoundException(`product ${productId} not found`);
    }
    if (product.createdById !== requestingUserId) {
      throw new ForbiddenException('not the owner of this product');
    }
    return this.orders.find({
      where: { productId },
      order: { createdAt: 'DESC' },
      relations: { product: true },
    });
  }

  async updateStatus(
    orderId: string,
    newStatus: 'LISTO' | 'ENTREGADO',
    requestingUserId: string,
  ): Promise<Order> {
    const order = await this.orders.findOne({
      where: { id: orderId },
      relations: { product: true },
    });
    if (!order) {
      throw new NotFoundException(`order ${orderId} not found`);
    }
    if (order.product.createdById !== requestingUserId) {
      throw new ForbiddenException('not the owner of this product');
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
