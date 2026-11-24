import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  NotFoundException,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import type { JwtUser } from '../auth/strategies/jwt.strategy';
import { PushSubscriptionsService } from './push-subscriptions.service';
import type { PushSubscriptionOwner } from './push-subscriptions.service';
import { SubscribeDto } from './dto/subscribe.dto';
import { UnsubscribeDto } from './dto/unsubscribe.dto';
import { PublicKeyDto } from './dto/public-key.dto';

const DEVICE_HEADER = 'x-device-id';

/**
 * A request that may carry a session.
 *
 * The session is optional: a visitor without a session can subscribe too,
 * and then the subscription stays anonymous.
 */
interface OptionalAuthedRequest extends Request {
  user?: JwtUser;
}

function requireDeviceId(value: string | undefined): string {
  if (!value || value.length === 0) {
    throw new BadRequestException('X-Device-Id header is required');
  }
  return value;
}

@Controller('push')
export class PushController {
  constructor(
    private readonly subscriptions: PushSubscriptionsService,
    private readonly config: ConfigService,
  ) {}

  // Public endpoint: lets the browser fetch the VAPID public key before the
  // user is authenticated. The key is non-secret by design. A missing key
  // surfaces a 404 (not a 500) so unauthenticated probes do not crash the
  // process.
  @Get('public-key')
  @HttpCode(200)
  async publicKey(): Promise<PublicKeyDto> {
    const publicKey = this.config.get<string>('VAPID_PUBLIC_KEY');
    if (!publicKey) {
      throw new NotFoundException('VAPID public key not configured');
    }
    return { publicKey };
  }

  /**
   * Subscribes the device.
   *
   * The session is optional: with one, the subscription is bound to the
   * account, to the business and to the role, which is what lets the notice
   * of a new order reach the team. Without one, the subscription stays
   * anonymous and keeps working for the notices that go by device.
   *
   * The answer does not change: the id and the endpoint of the subscription.
   */
  @Post('subscribe')
  @HttpCode(201)
  @UseGuards(OptionalJwtAuthGuard)
  async subscribe(
    @Body() dto: SubscribeDto,
    @Req() req: OptionalAuthedRequest,
  ): Promise<{ id: string; endpoint: string }> {
    const device = requireDeviceId(dto.deviceId);
    const sub = await this.subscriptions.subscribe(
      device,
      dto,
      this.ownerOf(req),
    );
    return { id: sub.id, endpoint: sub.endpoint };
  }

  /**
   * The owner of the subscription: the account of the session, if there is
   * one. Without a session there is no owner and the subscription is
   * anonymous.
   */
  private ownerOf(req: OptionalAuthedRequest): PushSubscriptionOwner | undefined {
    const user = req.user;
    if (!user) return undefined;
    return { userId: user.id, businessId: user.businessId, role: user.role };
  }

  // DELETE bodies are unreliable across reverse proxies, CDNs and many HTTP
  // client libraries, so the endpoint is read from a query parameter.
  @Delete('unsubscribe')
  @HttpCode(200)
  async unsubscribe(
    @Query() query: UnsubscribeDto,
    @Headers(DEVICE_HEADER) deviceId: string | undefined,
  ): Promise<{ removed: boolean }> {
    const owner = requireDeviceId(deviceId);
    const removed = await this.subscriptions.unsubscribe(owner, query.endpoint);
    return { removed };
  }

  /**
   * The subscriptions of the device.
   *
   * The device needs to know whether it is bound to the team of a business
   * (the role and the business), and it needs the endpoint and the keys
   * to unsubscribe. The account of the subscription does NOT travel to the
   * browser: the route answers to anybody that knows a device id, and the
   * id of an account is not something a device needs to know.
   */
  @Get('mine')
  async mine(@Headers(DEVICE_HEADER) deviceId: string | undefined) {
    const owner = requireDeviceId(deviceId);
    const rows = await this.subscriptions.listForDevice(owner);
    return rows.map((row) => ({
      id: row.id,
      deviceId: row.deviceId,
      endpoint: row.endpoint,
      p256dh: row.p256dh,
      auth: row.auth,
      role: row.role,
      businessId: row.businessId,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }));
  }
}