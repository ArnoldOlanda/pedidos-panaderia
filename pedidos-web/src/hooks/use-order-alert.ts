import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../store/auth';
import { useRecentBusinessOrders } from './use-orders';
import { playAlertSound } from '../lib/alert-sound';
import { toast } from '../lib/toast';
import { formatPrice } from '../lib/format';
import type { RecentOrder } from '../lib/orders';

/**
 * The alert of a new order.
 *
 * The panel listens to the orders of the business that appear while it is
 * open, and says so: a toast, a notification of the browser and a sound.
 * It is mounted in the layout of the panel and not in the board, so the
 * alert reaches the person even when she is looking at the catalog or at
 * the inventory.
 *
 * The orders that are already there when the panel is opened are not news:
 * they are in the board, where she reads them. The alert only speaks about
 * the ones that arrive from that moment on.
 */
export function useOrderAlert(): void {
  const user = useAuth((s) => s.user);
  const isStaff =
    (user?.role === 'OWNER' || user?.role === 'EMPLOYEE') &&
    Boolean(user?.businessId);

  // The moment the panel starts listening. It is the beginning of the
  // window the API is asked about.
  const [since, setSince] = useState<string | null>(null);
  // The orders that were already announced. A ref, not a state: it is a
  // bookkeeping of the alert, not something the UI draws.
  const announced = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!isStaff) {
      setSince(null);
      return;
    }
    setSince(new Date().toISOString());
  }, [isStaff]);

  const query = useRecentBusinessOrders(since);

  useEffect(() => {
    const orders = query.data;
    if (!orders || orders.length === 0) return;

    const fresh = orders.filter((order) => !announced.current.has(order.id));
    if (fresh.length === 0) return;

    // The oldest first: the last order is the one that is on top of the
    // stack of toasts.
    for (const order of [...fresh].reverse()) {
      announced.current.add(order.id);
      announce(order);
    }
  }, [query.data]);
}

/**
 * The three ways of saying it: the toast of the panel, the notification of
 * the browser (if it was granted) and the sound.
 */
function announce(order: RecentOrder): void {
  toast.info(
    `Nuevo pedido de ${order.buyerName} · ${formatPrice(order.total)}`,
  );
  void showBrowserNotification(order);
  playAlertSound();
}

/**
 * The notification of the browser.
 *
 * It is only shown when the permission was granted: asking for it in the
 * middle of the panel would be an ambush. The service worker shows it when
 * there is one (it is the way that works on the phone); the plain
 * notification is the fallback of the desktop.
 */
async function showBrowserNotification(order: RecentOrder): Promise<void> {
  if (typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;

  const title = 'Nuevo pedido';
  const options: NotificationOptions = {
    body: `${order.buyerName} · ${formatPrice(order.total)}`,
    icon: '/icon-192.png',
    badge: '/icon-512.png',
    tag: `order-${order.id}`,
  };

  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) {
      await registration.showNotification(title, options);
      return;
    }
    new Notification(title, options);
  } catch {
    // The browser refused the notification (some mobile browsers only
    // accept the one of the service worker): the toast already said it.
  }
}
