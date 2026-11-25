import { Button } from '@/components/ui/button';
import { useAuth } from '../store/auth';
import {
  usePushSubscriptions,
  useSubscribePush,
  useUnsubscribePush,
} from '../hooks/use-push';
import { PushBrowserHint } from './push-toggle';

/**
 * The switch of the notifications of the business.
 *
 * The team of the bakery wants to know about an order even when the panel
 * is closed: the browser of the shop (or the phone of the person on duty)
 * gets a push when an order enters.
 *
 * The subscription of the device belongs to the person who made it: the
 * session of the panel is what ties it to the business, so the push of the
 * business reaches the devices of the team and not the devices of the
 * buyers.
 */
export function StaffPushToggle() {
  const user = useAuth((s) => s.user);
  const businessId = user?.businessId ?? null;
  const isStaff = user?.role === 'OWNER' || user?.role === 'EMPLOYEE';

  const subsQuery = usePushSubscriptions();
  const subscribe = useSubscribePush();
  const unsubscribe = useUnsubscribePush();

  if (!isStaff || !businessId) return null;

  const subs = subsQuery.data ?? [];
  // The subscription that belongs to the business: the one made with the
  // session of the panel.
  const staffSub = subs.find(
    (sub) =>
      (sub.role === 'OWNER' || sub.role === 'EMPLOYEE') &&
      sub.businessId === businessId,
  );
  const isBusy = subscribe.isPending || unsubscribe.isPending;

  if (subsQuery.isLoading) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled
        aria-label="Cargando estado de notificaciones"
        className="text-muted-foreground"
      >
        …
      </Button>
    );
  }

  if (staffSub) {
    return (
      <>
        <span role="status" className="sr-only">
          Notificaciones del negocio activadas
        </span>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          aria-label={isBusy ? 'Desactivando los avisos' : undefined}
          title="Dejar de avisar por los pedidos en este dispositivo"
          disabled={isBusy}
          onClick={() => {
            unsubscribe.mutate(staffSub.endpoint);
          }}
        >
          {isBusy ? '…' : 'Desactivar avisos'}
        </Button>
        <PushBrowserHint />
      </>
    );
  }

  return (
    <>
      <span role="status" className="sr-only">
        Notificaciones del negocio desactivadas
      </span>
      <Button
        type="button"
        variant="default"
        size="sm"
        aria-label={isBusy ? 'Activando los avisos' : undefined}
        title="Recibir un aviso en este dispositivo cuando entre un pedido"
        disabled={isBusy}
        onClick={() => {
          // The subscription carries the session of the panel: that is what
          // ties the device to the business.
          subscribe.mutate();
        }}
      >
        {isBusy ? (
          '…'
        ) : (
          <>
            {/* On the narrow screen the header has no room for the long
                label: the short one says the same in fewer pixels, so the
                controls of the header stay on the screen. */}
            <span className="hidden sm:inline">Activar avisos de pedidos</span>
            <span className="sm:hidden">Activar avisos</span>
          </>
        )}
      </Button>
      <PushBrowserHint />
    </>
  );
}
