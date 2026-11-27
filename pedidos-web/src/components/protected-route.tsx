import { ReactNode } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth, type AuthPermissions } from '../store/auth';
import { usePermissions } from '../hooks/use-permissions';
import { Card, CardContent } from '@/components/ui/card';
import { sessionEndedDestination } from '../lib/auth';

export function ProtectedRoute({
  children,
  permission,
}: {
  children: ReactNode;
  /**
   * The permission the section needs. When the server does not grant it, the
   * screen is not shown: the API would refuse it anyway, and a screen that
   * fails is worse than an explanation.
   */
  permission?: keyof AuthPermissions;
}) {
  const status = useAuth((s) => s.status);
  const expiredRole = useAuth((s) => s.expiredRole);
  const expiredReason = useAuth((s) => s.expiredReason);
  const permissions = usePermissions();
  if (status === 'idle' || status === 'loading') {
    // A live region has to pre-exist and announce its own content change. This
    // component early-returns a different root per state, so there is no stable
    // parent to hold the region: the loading root itself is the region.
    return (
      <div role="status" className="p-8 text-center text-muted-foreground">
        Cargando…
      </div>
    );
  }
  if (status === 'unauthenticated') {
    /*
     * The session is gone. A buyer goes back to the public web (the shop is
     * open without a session); the team goes to the door. Somebody who never
     * signed in goes to the door as well.
     *
     * The destination is read from the store —the role and the reason of the
     * session that ended— so it does not depend on which navigation wins the
     * race with the one of the layout.
     */
    const destination = sessionEndedDestination(
      expiredRole,
      expiredReason ?? 'expired',
    );
    return (
      <Navigate to={destination.to} replace state={destination.state ?? undefined} />
    );
  }
  if (permission && !permissions[permission]) {
    return (
      <Card className="text-muted-foreground">
        <CardContent className="space-y-3">
          {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
          <h1 className="font-heading text-2xl font-semibold text-foreground">
            No tienes acceso a esta sección
          </h1>
          <p className="text-sm">
            Tu cuenta no puede usarla todavía. Si crees que es un error, pide a
            la persona que administra el negocio que te dé acceso.
          </p>
          <Link
            to="/catalog"
            className="inline-block text-sm font-medium text-primary hover:underline"
          >
            Volver al catálogo →
          </Link>
        </CardContent>
      </Card>
    );
  }
  return <>{children}</>;
}
