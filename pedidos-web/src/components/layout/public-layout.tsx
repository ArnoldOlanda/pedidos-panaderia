import { useEffect } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Toaster } from '@/components/ui/sonner';
import { useAuth } from '../../store/auth';
import { useCartTotalUnits } from '../../hooks/use-cart';
import { useLogout } from '../../hooks/use-logout';
import { useResendVerification } from '../../hooks/use-resend-verification';
import { PHOTO_CREDIT_LINE } from '../../lib/photos';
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
  const acknowledgeExpiry = useAuth((s) => s.acknowledgeExpiry);
  const logout = useLogout();
  const resend = useResendVerification();
  const navigate = useNavigate();
  // The cart is public: anybody can browse the catalog and fill a cart, so
  // the counter is visible with or without a session.
  const cartUnits = useCartTotalUnits();

  // A 401 with a live session means the session is gone (it was revoked or
  // it expired). The axios layer clears the context; here the person is sent
  // to the login page with the reason.
  useEffect(() => {
    if (!expired) return;
    acknowledgeExpiry();
    navigate('/login', {
      replace: true,
      state: { message: 'Esta sesión ya no está activa. Ingresa de nuevo' },
    });
  }, [expired, acknowledgeExpiry, navigate]);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-6 px-4 sm:px-6">
          <Link to="/" className="font-heading text-lg font-semibold tracking-tight">
            Pedidos Panadería
          </Link>

          <nav className="flex items-center gap-4 text-sm" aria-label="Navegación principal">
            <NavLink
              to="/catalog"
              className={({ isActive }) =>
                isActive ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'
              }
            >
              Catálogo
            </NavLink>
            {user && (
              <NavLink
                to="/orders"
                className={({ isActive }) =>
                  isActive ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'
                }
              >
                Mis pedidos
              </NavLink>
            )}

            <NavLink
              to="/cart"
              className={({ isActive }) =>
                isActive
                  ? 'inline-flex items-center gap-1 font-medium text-foreground'
                  : 'inline-flex items-center gap-1 text-muted-foreground hover:text-foreground'
              }
              aria-label={cartUnits > 0 ? `Carrito, ${cartUnits} unidades` : 'Carrito'}
            >
              Carrito
              {cartUnits > 0 && (
                <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
                  {cartUnits}
                </span>
              )}
            </NavLink>

            {!user && (
              <Button asChild size="sm">
                <Link to="/login">Ingresar</Link>
              </Button>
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
                className="text-muted-foreground"
              >
                Salir
              </Button>
            )}
            <PushToggle />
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
          <p>Pedidos Panadería · MVP</p>
          <p>Fotografías del set de arranque: {PHOTO_CREDIT_LINE}</p>
        </div>
      </footer>
      <Toaster richColors closeButton position="top-center" />
    </div>
  );
}
