import { useEffect } from 'react';
import { Link, Outlet, useMatches, useNavigate } from 'react-router-dom';
import { Toaster } from '@/components/ui/sonner';
import { sessionEndedDestination } from '../../lib/auth';
import { useAuth } from '../../store/auth';

/**
 * The entrance of the app.
 *
 * Here the person is not part of the shop yet: there is no header with the
 * catalog or the cart, and no footer with the push notice. The layout has
 * its own, minimal chrome: the name of the business that goes back to the
 * shop, the card in the middle, and a discreet line at the bottom with the
 * way out.
 *
 * It keeps `data-view="public"`: the entrance is part of the shop, so it
 * keeps the paper ground, the flat radius and the motion of the shop. What
 * changes here is the chrome, not the skin.
 */
export function AuthLayout() {
  const expired = useAuth((s) => s.expired);
  const expiredRole = useAuth((s) => s.expiredRole);
  const expiredReason = useAuth((s) => s.expiredReason);
  const acknowledgeExpiry = useAuth((s) => s.acknowledgeExpiry);
  const navigate = useNavigate();
  const matches = useMatches();

  /*
   * The door of the team is asked to the route that answered, not to the
   * address in the bar: a trailing slash or a renamed path does not break
   * the door. The id lives in the router.
   */
  const isStaffEntry = matches.some((match) => match.id === 'staff-entry');

  /*
   * A 401 with a live session means the session is gone: the person is sent
   * where they belong, exactly like in the shop and in the panel. A buyer
   * goes back to the public web and the team goes to the door. The flag is
   * acknowledged at the same time, so the next public page does not
   * redirect with an old message.
   */
  useEffect(() => {
    if (!expired) return;
    acknowledgeExpiry();
    const destination = sessionEndedDestination(
      expiredRole,
      expiredReason ?? 'expired',
    );
    navigate(destination.to, {
      replace: true,
      state: destination.state,
    });
  }, [expired, expiredRole, expiredReason, acknowledgeExpiry, navigate]);

  return (
    <div
      data-view="public"
      className="flex min-h-screen flex-col bg-background text-foreground"
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-8 sm:px-6">
        <header>
          <Link
            to="/"
            className="font-heading text-base font-semibold tracking-tight whitespace-nowrap sm:text-lg"
          >
            Pedidos Panadería
          </Link>
        </header>

        <main className="flex flex-1 items-center justify-center py-10">
          <Outlet />
        </main>

        <footer className="flex flex-col gap-1 border-t border-border pt-4 text-xs text-muted-foreground">
          <p>Pedidos Panadería · MVP</p>
          {/*
            The door of the team is the only way into the panel from the
            entrance of the shop: the footer of the shop is not here, so the
            link lives in this line. On the door of the team the way out is
            already in the card of the form, and it is not repeated here.
          */}
          {!isStaffEntry && (
            <nav aria-label="Accesos de la entrada">
              <Link
                to="/admin/login"
                className="motion-link w-fit hover:text-foreground"
              >
                Panel del negocio
              </Link>
            </nav>
          )}
        </footer>
      </div>
      <Toaster richColors closeButton position="top-center" />
    </div>
  );
}
