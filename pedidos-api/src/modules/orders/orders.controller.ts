import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import type { JwtUser } from '../auth/strategies/jwt.strategy';
import { PushPresenceService } from '../push/push-presence.service';
import { OrdersService } from './orders.service';
import type { OrderView, RecentOrderView } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { BusinessOrdersQueryDto } from './dto/business-orders-query.dto';
import { RecentOrdersQueryDto } from './dto/recent-orders-query.dto';
import { UpdateOrderPaymentDto } from './dto/update-order-payment.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';

interface AuthedRequest extends Request {
  user: JwtUser;
}

/** The header that says which device is making the request. */
const DEVICE_HEADER = 'x-device-id';

@Controller('orders')
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly presence: PushPresenceService,
  ) {}

  /**
   * The order of the buyer of the session.
   *
   * It needs a session: an order belongs to an account, and the account is
   * what proves it is yours.
   */
  @Post()
  @HttpCode(201)
  @UseGuards(JwtAuthGuard)
  async create(
    @Body() dto: CreateOrderDto,
    @Req() req: AuthedRequest,
  ): Promise<OrderView> {
    return this.orders.create(dto, {
      id: req.user.id,
      emailVerified: req.user.emailVerified,
    });
  }

  /**
   * The orders of the buyer of the session, newest first.
   *
   * There is no public lookup of orders anymore: nobody sees the orders of
   * somebody else, with a session or without one.
   */
  @Get('mine')
  @UseGuards(JwtAuthGuard)
  async mine(@Req() req: AuthedRequest): Promise<OrderView[]> {
    return this.orders.listMine(req.user.id);
  }

  /**
   * The board of the business.
   *
   * Every employee of the business sees every order of the business: the
   * board does not hang from a product, it hangs from the business. The
   * filters narrow it (state, payment, channel and dates).
   */
  @Get('business')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  async business(
    @Query() query: BusinessOrdersQueryDto,
    @Req() req: AuthedRequest,
  ): Promise<OrderView[]> {
    return this.orders.listBusiness(
      { id: req.user.id, businessId: req.user.businessId },
      query,
    );
  }

  /**
   * The orders of the business that appeared after a moment.
   *
   * It is the read the alert of a new order uses: it has no filters, so a
   * new order is found even when the board is narrowed by state, payment,
   * channel or dates.
   *
   * The request also says which device is looking at the panel: the panel
   * warns about the new order with a toast, a notification and a sound, so
   * the push of the business skips the devices that are here (they already
   * heard the warning of the panel).
   */
  @Get('business/recent')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  async recent(
    @Query() query: RecentOrdersQueryDto,
    @Req() req: AuthedRequest,
    @Headers(DEVICE_HEADER) deviceId?: string,
  ): Promise<RecentOrderView[]> {
    if (deviceId) {
      // The presence belongs to the business of the session: a browser
      // shared by two businesses must not mute the push of the other one.
      this.presence.markSeen(deviceId, req.user.businessId);
    }
    return this.orders.listRecentSince(
      { id: req.user.id, businessId: req.user.businessId },
      query.since ? new Date(query.since) : undefined,
    );
  }

  @Get('by-product/:productId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  async byProduct(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Req() req: AuthedRequest,
  ): Promise<OrderView[]> {
    return this.orders.listByProduct(productId, {
      id: req.user.id,
      businessId: req.user.businessId,
    });
  }

  /**
   * The payment of an order, confirmed by the business.
   *
   * There is no integration with a payment provider: the person who saw the
   * money arrive marks the order as paid.
   */
  @Patch(':id/payment')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  @HttpCode(200)
  async updatePayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrderPaymentDto,
    @Req() req: AuthedRequest,
  ): Promise<OrderView> {
    return this.orders.updatePayment(id, dto.paymentStatus, {
      id: req.user.id,
      businessId: req.user.businessId,
    });
  }

  @Patch(':id/status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'EMPLOYEE')
  @HttpCode(200)
  async updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrderStatusDto,
    @Req() req: AuthedRequest,
  ): Promise<OrderView> {
    return this.orders.updateStatus(id, dto.status, {
      id: req.user.id,
      businessId: req.user.businessId,
    });
  }
}
