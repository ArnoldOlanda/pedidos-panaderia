import { useEffect, useRef } from 'react';
import { ShoppingCart } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Toaster } from '@/components/ui/sonner';
import { cn } from '../../lib/utils';
import { useAuth } from '../../store/auth';
import { useCartTotalUnits } from '../../hooks/use-cart';
import { useLogout, useResendVerification } from '../../hooks/use-auth';
import { PHOTO_CREDIT_LINE } from '../../lib/photos';
import {
  sessionEndedDestination,
  SESSION_CLOSED_MESSAGE,
} from '../../lib/auth';
import { toast } from '../../lib/toast';
import { PushBrowserHint, PushToggle } from '../push-toggle';

/**
 * The public view of the bakery.
 *
 * There is no sidebar here: this is the shop the buyer walks into. The
 * header carries the two states of the buyer (guest and signed in) and the
 * cart; the footer carries the business and the credit of the photographs.
 */
export function PublicLayout() {
  const user = useAuth((s) => s.user);
  const expired = useAuth((s) => s.expired);
  const expiredRole = useAuth((s) => s.expiredRole);
  const expiredReason = useAuth((s) => s.expiredReason);
  const acknowledgeExpiry = useAuth((s) => s.acknowledgeExpiry);
  const logout = useLogout();
  const resend = useResendVerification();
  const navigate = useNavigate();
  const location = useLocation();

  // The cart is public: anybody can browse the catalog and fill a cart, so
  // the counter is visible with or without a session.
  const cartUnits = useCartTotalUnits();

  // A 401 with a live session means the session is gone (it was revoked or
  // it expired). The axios layer clears the context; here the person is sent
  // where they belong: a buyer goes back to the shop and the team goes to
  // the door.
  useEffect(() => {
    if (!expired) return;
    acknowledgeExpiry();
    const destination = sessionEndedDestination(expiredRole, expiredReason ?? 'expired');
    navigate(destination.to, {
      replace: true,
      state: destination.state,
    });
  }, [expired, expiredRole, expiredReason, acknowledgeExpiry, navigate]);

  // The session of a buyer just closed: the shop says it once, and forgets
  // the flag so a reload does not repeat it.
  const sessionNoticeShown = useRef(false);
  useEffect(() => {
    if (!location.state?.sessionClosed) return;
    // The effect can run twice in development (StrictMode): the notice is
    // shown once.
    if (sessionNoticeShown.current) return;
    sessionNoticeShown.current = true;
    toast.info(SESSION_CLOSED_MESSAGE);
    navigate(`${location.pathname}${location.search}`, {
      replace: true,
      state: null,
    });
  }, [location.state, location.pathname, location.search, navigate]);

  return (
    <div
      data-view="public"
      className="flex min-h-screen flex-col bg-background text-foreground"
    >
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-6 px-4 sm:px-6">
          <Link
            to="/"
            className="font-heading text-base font-semibold tracking-tight whitespace-nowrap sm:text-lg"
          >
            Pedidos Panadería
          </Link>

          <nav className="flex items-center gap-4 text-sm" aria-label="Navegación principal">
            {/* The main action reads the same here and in the hero of the
                home: "Ver el catálogo" is the way to order. */}
            <NavLink
              to="/catalog"
              className={({ isActive }) =>
                cn(
                  'motion-link whitespace-nowrap',
                  isActive
                    ? 'font-medium text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )
              }
            >
              Ver el catálogo
            </NavLink>
            {user && (
              <NavLink
                to="/orders"
                className={({ isActive }) =>
                  cn(
                    'motion-link hidden sm:inline',
                    isActive
                      ? 'font-medium text-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )
                }
              >
                Mis pedidos
              </NavLink>
            )}

            {/* On the narrow screen the cart is the icon alone: the header
                has no room for four words. */}
            <NavLink
              to="/cart"
              className={({ isActive }) =>
                cn(
                  'motion-link inline-flex items-center gap-1',
                  isActive
                    ? 'font-medium text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )
              }
              aria-label={cartUnits > 0 ? `Carrito, ${cartUnits} unidades` : 'Carrito'}
            >
              <ShoppingCart aria-hidden="true" className="size-4 sm:hidden" />
              <span className="hidden sm:inline">Carrito</span>
              {cartUnits > 0 && (
                <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
                  {cartUnits}
                </span>
              )}
            </NavLink>

            {!user && (
              <div className="flex items-center gap-3">
                <Link
                  to="/register"
                  className="motion-link hidden text-muted-foreground hover:text-foreground sm:inline"
                >
                  Crear una cuenta
                </Link>
                <Button asChild size="sm" className="motion-button">
                  <Link to="/login">Ingresar</Link>
                </Button>
              </div>
            )}
            {user && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={logout.isPending}
                onClick={() => {
                  logout.mutate();
                }}
                className="motion-button text-muted-foreground"
              >
                Salir
              </Button>
            )}
          </nav>
        </div>
      </header>

      {/*
        The account without a confirmed email can browse, but cannot order.
        The notice warns about it without blocking the navigation: the person
        still sees the catalog while the mail is on its way.
      */}
      {user && user.emailVerified === false && (
        <div className="border-b border-border bg-muted/50 px-4 py-2">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 text-sm">
            <p className="text-muted-foreground">
              Todavía no confirmamos tu correo. Para hacer pedidos, confirma el
              enlace que te enviamos.
            </p>
            <Button
              type="button"
              variant="link"
              size="sm"
              disabled={resend.isPending}
              onClick={() => {
                resend.mutate();
              }}
            >
              {resend.isPending
                ? 'Enviando…'
                : 'Resenviar el correo de confirmación'}
            </Button>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <Outlet />
      </main>

      <footer className="border-t border-border bg-muted/30">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-muted-foreground sm:px-6">
          <PushBrowserHint />
          {/* The notifications live in the footer: in the header they would
              compete with the one action of the screen. Here they are a
              quiet second button, not a filled one. */}
          <div className="w-fit [&_button]:border [&_button]:border-border [&_button]:bg-transparent [&_button]:text-muted-foreground [&_button:hover]:bg-muted">
            <PushToggle />
          </div>
          <p>Pedidos Panadería · MVP</p>
          <p>Fotografías del set de arranque: {PHOTO_CREDIT_LINE}</p>
          {/* On the narrow screen the header has no room for these links:
              they live here. */}
          <nav
            className="flex flex-col gap-1 sm:hidden"
            aria-label="Navegación de la cuenta"
          >
            {user && (
              <Link to="/orders" className="motion-link hover:text-foreground">
                Mis pedidos
              </Link>
            )}
            {!user && (
              <Link to="/register" className="motion-link hover:text-foreground">
                Crear una cuenta
              </Link>
            )}
          </nav>
          {/* The staff of the business come to the panel from here: without a
              session they land on the door of the team, not on an expulsion. */}
          <Link
            to="/admin/login"
            className="motion-link w-fit hover:text-foreground"
          >
            Panel del negocio
          </Link>
        </div>
      </footer>
      <Toaster richColors closeButton position="top-center" />
    </div>
  );
}
