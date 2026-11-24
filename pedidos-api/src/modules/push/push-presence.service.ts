import { Injectable } from '@nestjs/common';

/**
 * The window of presence by default: a minute.
 *
 * It is the time the notice of a new order waits before it considers that
 * the panel of that device is closed. The panel asks for the orders every
 * few seconds, so a minute is generous: it covers a request that is late,
 * a tab that was in the background, or a network that blinked.
 */
export const DEFAULT_PRESENCE_WINDOW_MS = 60_000;

/**
 * How long a presence is remembered before the sweep forgets it.
 *
 * It is longer than the window of the notice: the sweep exists to keep the
 * memory bounded, not to decide who hears the notice. A window longer than
 * this is not supported.
 */
const PRESENCE_MAX_AGE_MS = 5 * 60_000;

/**
 * Which devices are looking at the panel right now.
 *
 * The panel warns about the new order with a toast, a notification and a
 * sound (the notice of the phase 1). The push of the business warns about
 * the same order, but it reaches the devices that do not have the panel
 * open. A device that is looking at the panel must not hear it twice: the
 * polling of the panel marks it as present, and the push skips it.
 *
 * The presence lives in memory on purpose: it is a fact of the last few
 * seconds, not a state of the business. It does not survive a restart of
 * the API, and that is fine: after a restart nobody has heard the notice
 * yet, so the push is welcome.
 *
 * The entries expire by themselves: the ones that are too old are swept
 * away, so the memory does not grow with the devices of the days.
 */
@Injectable()
export class PushPresenceService {
  /**
   * The last moment each device was seen, by device AND by business.
   *
   * The business is part of the key on purpose: a browser can be shared,
   * and the panel of one business must not mask the push of another one
   * (the push would be lost in silence). The presence says that a device
   * is looking at the panel of a business, not that it is looking at
   * something.
   */
  private readonly lastSeen = new Map<string, number>();

  /** How many devices are remembered. */
  get size(): number {
    return this.lastSeen.size;
  }

  /**
   * Marks a device as looking at the panel of a business.
   *
   * The moment is the one of the server: the client cannot say when it
   * looked, and it does not have to.
   */
  markSeen(deviceId: string, businessId: string): void {
    if (!deviceId) return;
    this.lastSeen.set(this.key(deviceId, businessId), Date.now());
    this.sweep();
  }

  /**
   * Whether the device was seen inside the window, in that business.
   *
   * A device that was never seen, or that was seen too long ago, is not
   * there: the notice of the business has to reach it. A device that is
   * looking at the panel of another business is not there either: that
   * panel already warned about its own orders, not about these.
   */
  isPresent(
    deviceId: string,
    businessId: string,
    windowMs: number = DEFAULT_PRESENCE_WINDOW_MS,
  ): boolean {
    const seenAt = this.lastSeen.get(this.key(deviceId, businessId));
    if (seenAt === undefined) return false;
    // The entry is not deleted here: the sweep is the one that forgets the
    // old devices, and the window asked about can be wider than the
    // default one.
    return Date.now() - seenAt <= windowMs;
  }

  /**
   * The key of a presence: the device and the business it belongs to.
   *
   * The separator cannot appear in an uuid, so two different pairs never
   * share a key.
   */
  private key(deviceId: string, businessId: string): string {
    return `${businessId}::${deviceId}`;
  }

  /**
   * Forgets the devices that were seen too long ago.
   *
   * The sweep runs when a device is marked, so the memory only grows with
   * the devices that are really there.
   */
  private sweep(): void {
    const now = Date.now();
    for (const [deviceId, seenAt] of this.lastSeen) {
      if (now - seenAt > PRESENCE_MAX_AGE_MS) {
        this.lastSeen.delete(deviceId);
      }
    }
  }
}
