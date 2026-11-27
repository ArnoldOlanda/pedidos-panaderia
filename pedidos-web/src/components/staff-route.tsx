import { ReactNode } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth, type AuthUserRole } from '../store/auth';
import { usePermissions } from '../hooks/use-permissions';
import { Card, CardContent } from '@/components/ui/card';
import { sessionEndedDestination } from '../lib/auth';

/**
 * A section that only the staff of the business can open.
 *
 * The buyer that lands here is sent to the shop with a message: the panel
 * is not a page the buyer has to be refused by, it is a place that is not
 * his.
 */
export function StaffRoute({
  children,
  roles = ['OWNER', 'EMPLOYEE'],
}: {
  children: ReactNode;
  /** The roles that can open the section. */
  roles?: AuthUserRole[];
}) {
  const status = useAuth((s) => s.status);
  const user = useAuth((s) => s.user);
  const expiredRole = useAuth((s) => s.expiredRole);
  const expiredReason = useAuth((s) => s.expiredReason);
  const permissions = usePermissions();

  if (status === 'idle' || status === 'loading') {
    // A live region has to pre-exist and announce its own content change.
    // This component early-returns a different root per state, so there is
    // no stable parent to hold the region: the loading root itself is the
    // region.
    return (
      <div role="status" className="p-8 text-center text-muted-foreground">
        Cargando…
      </div>
    );
  }
  if (status === 'unauthenticated') {
    // The session is gone: the person goes where they belong. A buyer goes
    // back to the public web; the team goes to the door.
    const destination = sessionEndedDestination(
      expiredRole,
      expiredReason ?? 'expired',
    );
    return (
      <Navigate to={destination.to} replace state={destination.state ?? undefined} />
    );
  }
  if (!user || !roles.includes(user.role)) {
    return (
      <Card className="text-muted-foreground">
        <CardContent className="space-y-3">
          {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
          <h1 className="font-heading text-2xl font-semibold text-foreground">
            Esta sección es del panel del negocio
          </h1>
          <p className="text-sm">
            Tu cuenta es de comprador: puede pedir, ver sus pedidos y nada
            más. Si crees que es un error, pide a la persona que administra el
            negocio que te dé acceso.
          </p>
          <Link
            to="/catalog"
            className="inline-block text-sm font-medium text-primary hover:underline"
          >
            Volver a la tienda →
          </Link>
        </CardContent>
      </Card>
    );
  }
  // A staff member without the permission of this particular screen: the
  // screen is not shown, because the API would refuse it anyway.
  if (Object.values(permissions).every((granted) => !granted)) {
    return (
      <Card className="text-muted-foreground">
        <CardContent className="space-y-3">
          <h1 className="font-heading text-2xl font-semibold text-foreground">
            No tienes acceso a esta sección
          </h1>
          <Link
            to="/catalog"
            className="inline-block text-sm font-medium text-primary hover:underline"
          >
            Volver a la tienda →
          </Link>
        </CardContent>
      </Card>
    );
  }
  return <>{children}</>;
}
