import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, QueryFailedError, Repository } from 'typeorm';
import { User, type UserRole } from '../users/user.entity';
import { PushSubscription } from './push-subscription.entity';
import { SubscribeDto } from './dto/subscribe.dto';

/**
 * The team member a subscription belongs to.
 *
 * It is the session of the moment of the subscription: the account, the
 * business and the role. A subscription made without a session has no
 * owner: it belongs to the device and to nobody else.
 */
export interface PushSubscriptionOwner {
  /** The account that subscribed. */
  userId: string;
  /** The business of that account. */
  businessId: string;
  /** The role of that account in the business. */
  role: UserRole;
}

/** The roles that hear the notice of the business. */
export const TEAM_ROLES: UserRole[] = ['OWNER', 'EMPLOYEE'];

@Injectable()
export class PushSubscriptionsService {
  constructor(
    @InjectRepository(PushSubscription)
    private readonly subs: Repository<PushSubscription>,
    // The accounts of the subscriptions: the truth about a person lives in
    // the users table, not in the row of the subscription.
    @InjectRepository(User)
    private readonly users: Repository<User>,
  ) {}

  // Postgres SQLSTATE for unique_violation. The endpoint column has a UNIQUE
  // index, so two concurrent subscribers for the same endpoint can both pass
  // the existence check below; the second save() then surfaces this code.
  private static readonly PG_UNIQUE_VIOLATION = '23505';

  private isUniqueEndpointViolation(err: unknown): boolean {
    if (!(err instanceof QueryFailedError)) return false;
    const driverCode = (err as unknown as { driverError?: { code?: string } })
      .driverError?.code;
    return driverCode === PushSubscriptionsService.PG_UNIQUE_VIOLATION;
  }

  /**
   * Subscribes a device, with or without a session.
   *
   * The subscription is bound to the team when there is a session: the row
   * carries the account, the business and the role, which is what lets the
   * notice of a new order reach the team and only the team (the buyer
   * shares the business with the owner, so the role is what tells them
   * apart).
   *
   * Without a session the subscription stays anonymous: it keeps working for
   * the notices that go by device, and it hears nothing of the business.
   */
  async subscribe(
    deviceId: string,
    dto: SubscribeDto,
    owner?: PushSubscriptionOwner,
  ): Promise<PushSubscription> {
    const existing = await this.subs.findOne({
      where: { endpoint: dto.endpoint },
    });
    if (existing) {
      if (existing.deviceId !== deviceId) {
        // Re-bind instead of rejecting. The push endpoint is owned by the
        // browser, not by us; the same browser can re-subscribe with a
        // fresh deviceId after localStorage is cleared, an incognito
        // window opens, or the user switches profiles. We update the
        // existing row's owner to the new deviceId and refresh the keys
        // (which may also have rotated on the browser side). The race
        // path below still translates a 23505 from save() to 409, so two
        // truly concurrent re-binds for the same endpoint still surface
        // as a domain conflict.
        existing.deviceId = deviceId;
        existing.p256dh = dto.keys.p256dh;
        existing.auth = dto.keys.auth;
        this.bind(existing, owner);
        try {
          return await this.subs.save(existing);
        } catch (err) {
          if (this.isUniqueEndpointViolation(err)) {
            throw new ConflictException(
              'endpoint already registered to another device',
            );
          }
          throw err;
        }
      }
      existing.p256dh = dto.keys.p256dh;
      existing.auth = dto.keys.auth;
      this.bind(existing, owner);
      try {
        return await this.subs.save(existing);
      } catch (err) {
        // Race: another writer beat us to the unique-index slot. Surface as
        // a domain conflict rather than a 500.
        if (this.isUniqueEndpointViolation(err)) {
          throw new ConflictException(
            'endpoint already registered to another device',
          );
        }
        throw err;
      }
    }
    const created = this.subs.create({
      deviceId,
      endpoint: dto.endpoint,
      p256dh: dto.keys.p256dh,
      auth: dto.keys.auth,
      ...this.binding(owner),
    });
    try {
      return await this.subs.save(created);
    } catch (err) {
      // Race: a concurrent subscribe inserted the same endpoint between our
      // findOne() and save(). The other writer owns the row, which is a
      // conflict from this caller's perspective.
      if (this.isUniqueEndpointViolation(err)) {
        throw new ConflictException(
          'endpoint already registered to another device',
        );
      }
      throw err;
    }
  }

  async unsubscribe(deviceId: string, endpoint: string): Promise<boolean> {
    const result = await this.subs.delete({ deviceId, endpoint });
    return (result.affected ?? 0) > 0;
  }

  async listForDevice(deviceId: string): Promise<PushSubscription[]> {
    return this.subs.find({
      where: { deviceId },
      order: { updatedAt: 'DESC' },
    });
  }

  /**
   * The subscriptions that hear the notice of the business.
   *
   * The business is the boundary: the business of somebody else never
   * receives the notice.
   *
   * The role of the row is NOT trusted: it is the snapshot of the moment
   * of the subscription, and it never changes by itself. An account that
   * was deactivated, that stopped being part of the team, or that moved to
   * another business keeps its row, and that row must not keep hearing the
   * notices of the business. The truth lives in the `users` table, so the
   * accounts are read and the row is kept only when the account is right
   * now an active member of the staff of that business.
   *
   * A row without an account (the subscription of a visitor without a
   * session) never belongs to the business.
   */
  async listForBusiness(businessId: string): Promise<PushSubscription[]> {
    const rows = await this.subs.find({ where: { businessId } });
    if (rows.length === 0) return [];

    const accountIds = [
      ...new Set(
        rows
          .map((row) => row.userId)
          .filter((id): id is string => !!id),
      ),
    ];
    if (accountIds.length === 0) return [];

    const accounts = await this.users.find({
      where: { id: In(accountIds) },
    });
    const accountsById = new Map(accounts.map((account) => [account.id, account]));

    return rows.filter((row) => {
      if (!row.userId) return false;
      const account = accountsById.get(row.userId);
      if (!account) return false;
      if (!account.isActive) return false;
      if (!TEAM_ROLES.includes(account.role)) return false;
      return account.businessId === businessId;
    });
  }

  /**
   * Writes the owner of the subscription on the row.
   *
   * The binding of a previous session is replaced by the new one: the row
   * says who owns the subscription now. A subscription made without a
   * session is anonymous, so a row that was bound to somebody else goes
   * back to being anonymous.
   */
  private bind(
    sub: PushSubscription,
    owner?: PushSubscriptionOwner,
  ): void {
    const binding = this.binding(owner);
    sub.userId = binding.userId;
    sub.businessId = binding.businessId;
    sub.role = binding.role;
  }

  /** The three fields of the owner of a subscription, null when anonymous. */
  private binding(owner?: PushSubscriptionOwner): {
    userId: string | null;
    businessId: string | null;
    role: UserRole | null;
  } {
    return {
      userId: owner?.userId ?? null,
      businessId: owner?.businessId ?? null,
      role: owner?.role ?? null,
    };
  }

  async findStale(
    sub: PushSubscription,
    errorStatusCode: number,
  ): Promise<boolean> {
    return errorStatusCode === 404 || errorStatusCode === 410;
  }

  async requireOwnedByDevice(
    sub: PushSubscription,
    deviceId: string,
  ): Promise<PushSubscription> {
    if (!sub) {
      throw new NotFoundException('push subscription not found');
    }
    if (sub.deviceId !== deviceId) {
      throw new NotFoundException('push subscription not found');
    }
    return sub;
  }
}
