import { useEffect } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Toaster } from '@/components/ui/sonner';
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
  const acknowledgeExpiry = useAuth((s) => s.acknowledgeExpiry);
  const location = useLocation();

  // The door of the team is not the door of the shop: the way out of here
  // is the store, and the way into the panel is the other door.
  const isStaffEntry = location.pathname === '/admin/login';

  /*
   * A 401 with a live session means the session is gone. The shop layouts
   * send the person to this screen with the reason in the navigation state;
   * here the flag is only acknowledged, so it does not stay lit and make the
   * next public page redirect with an old message.
   */
  useEffect(() => {
    if (!expired) return;
    acknowledgeExpiry();
  }, [expired, acknowledgeExpiry]);

  return (
    <div
      data-view="public"
      className="flex min-h-screen flex-col bg-background text-foreground"
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-8 sm:px-6">
        <Link
          to="/"
          className="font-heading text-base font-semibold tracking-tight whitespace-nowrap sm:text-lg"
        >
          Pedidos Panadería
        </Link>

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
            <Link
              to="/admin/login"
              className="motion-link w-fit hover:text-foreground"
            >
              Panel del negocio
            </Link>
          )}
        </footer>
      </div>
      <Toaster richColors closeButton position="top-center" />
    </div>
  );
}
