import { useEffect, useRef, useState } from 'react';
import { LogOut, Menu, ShoppingCart, X } from 'lucide-react';
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  type NavLinkRenderProps,
} from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Toaster } from '@/components/ui/sonner';
import { cn } from '@/lib/utils';
import { useAuth } from '../store/auth';
import { useCartTotalUnits } from '../hooks/use-cart';
import { usePermissions } from '../hooks/use-permissions';
import { useLogout } from '../hooks/use-logout';
import { useResendVerification } from '../hooks/use-resend-verification';
import { PushToggle, PushBrowserHint } from './push-toggle';

// The aside and the toggler share this id so the toggler's
// `aria-controls` always points at a real element, even when the
// sidebar is rendered off-screen on mobile.
const SIDEBAR_ID = 'primary-sidebar';

export function Layout() {
  const user = useAuth((s) => s.user);
  const expired = useAuth((s) => s.expired);
  const acknowledgeExpiry = useAuth((s) => s.acknowledgeExpiry);
  const permissions = usePermissions();
  const logout = useLogout();
  const resend = useResendVerification();
  const navigate = useNavigate();
  const location = useLocation();
  // The cart is public: anybody can browse the catalog and fill a cart, so
  // the counter is visible with or without a session.
  const cartUnits = useCartTotalUnits();

  const [open, setOpen] = useState(false);
  const togglerRef = useRef<HTMLButtonElement>(null);
  const asideRef = useRef<HTMLElement>(null);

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

  // The drawer closes whenever the route changes: `NavLink` is the only
  // way to navigate in the SPA, so the pathname change is the canonical
  // event to sync the drawer state with.
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  // Escape closes the drawer. Without it, the keyboard / screen-reader
  // user has no way to dismiss the modal-style aside.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // Focus + body scroll lock. On open: move focus to the first nav link
  // and freeze the body so the page underneath does not scroll while the
  // modal is up. On close: return focus to the toggler.
  useEffect(() => {
    if (open) {
      const firstLink =
        asideRef.current?.querySelector<HTMLAnchorElement>('a[href]');
      firstLink?.focus();
      const previous = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = previous;
      };
    }
    togglerRef.current?.focus();
  }, [open]);

  // NavLink sets aria-current="page" on the active link, so keyboard and
  // screen-reader users get the current page. The active item uses the full
  // foreground colour; the rest stay muted.
  const navLinkClassName = ({ isActive }: Pick<NavLinkRenderProps, 'isActive'>) =>
    cn(
      'py-2 px-4 rounded-xl transition-colors hover:bg-primary/10',
      isActive
        ? 'font-medium text-foreground bg-primary/30'
        : 'text-muted-foreground',
    );

  return (
    <div className="h-screen max-h-screen flex flex-col bg-background text-foreground">
      <header className="bg-card border-b border-border px-4 py-3 h-13 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button
            ref={togglerRef}
            type="button"
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-expanded={open}
            aria-controls={SIDEBAR_ID}
            aria-label={open ? 'Cerrar menú' : 'Abrir menú'}
            onClick={() => {
              setOpen((v) => !v);
            }}
          >
            {open ? (
              <X aria-hidden="true" />
            ) : (
              <Menu aria-hidden="true" />
            )}
          </Button>
          <Link to="/" className="font-semibold text-primary">
            Pedidos Panadería
          </Link>
        </div>
        <nav className="flex gap-4 text-sm items-center">
          <NavLink
            to="/cart"
            className={({ isActive }) =>
              cn(navLinkClassName({ isActive }), 'inline-flex items-center gap-1')
            }
            aria-label={
              cartUnits > 0 ? `Carrito, ${cartUnits} unidades` : 'Carrito'
            }
          >
            <ShoppingCart aria-hidden="true" className="size-4" />
            Carrito
            {cartUnits > 0 && (
              <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
                {cartUnits}
              </span>
            )}
          </NavLink>
          {!user && (
            <NavLink to="/login" className={navLinkClassName}>
              Ingresar
            </NavLink>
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
              <LogOut aria-hidden="true" />
              Salir
            </Button>
          )}
          {<PushToggle />}
        </nav>
      </header>

      {/*
        The account without a confirmed email can browse, but cannot order.
        The notice warns about it without blocking the navigation: the person
        still sees the catalog while the mail is on its way.
      */}
      {user && user.emailVerified === false && (
        <div className="border-b border-border bg-muted/50 px-4 py-2">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 text-sm">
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
                : 'Reenviar el correo de confirmación'}
            </Button>
          </div>
        </div>
      )}

      {/*
        Backdrop is a real <button> (not a <div>) so keyboard users can
        focus and activate it. Always rendered so `transition-opacity`
        runs both ways; `pointer-events-none` keeps it inert when closed,
        and `lg:hidden` removes it on desktop where the sidebar is
        persistent and there is nothing to dismiss.
      */}
      <button
        type="button"
        aria-label="Cerrar menú"
        tabIndex={open ? 0 : -1}
        onClick={() => {
          setOpen(false);
        }}
        className={cn(
          'fixed inset-0 z-30 bg-black/40 transition-opacity duration-200',
          'lg:hidden',
          open ? 'opacity-100' : 'opacity-0 pointer-events-none',
        )}
      />

      {/* The middle row takes the space that is left: the notice above and the
          footer below change the height, and a fixed calculation would cut
          the footer. */}
      <div className="flex flex-1 min-h-0">
        <aside
          ref={asideRef}
          id={SIDEBAR_ID}
          data-state={open ? 'open' : 'closed'}
          aria-label="Navegación principal"
          aria-modal={open ? true : undefined}
          className={cn(
            'fixed inset-y-0 left-0 z-40 w-72 bg-card border-r border-border p-4 flex flex-col',
            'transition-transform duration-200 ease-in-out',
            'lg:static lg:z-auto',
            open ? 'translate-x-0' : '-translate-x-full',
            'lg:translate-x-0',
          )}
        >
          <NavLink to="/catalog" className={navLinkClassName}>
            Catálogo
          </NavLink>
          {/* The catalog of the business is read and written by the whole
              staff (owner and employees); the buyer stays out of it. The group
              shows up with `canManageCatalog`. */}
          {permissions.canManageCatalog && (
            <>
              <NavLink to="/vendor/recipes" className={navLinkClassName}>
                Recetas
              </NavLink>
              <NavLink to="/vendor/ingredients" className={navLinkClassName}>
                Insumos
              </NavLink>
            </>
          )}
          {permissions.canPublishProducts && (
            <NavLink to="/vendor/products" className={navLinkClassName}>
              Productos
            </NavLink>
          )}
          {permissions.canManageOrders && (
            <NavLink to="/vendor/orders" className={navLinkClassName}>
              Pedidos
            </NavLink>
          )}
          {permissions.canManageStaff && (
            <NavLink to="/vendor/invitations" className={navLinkClassName}>
              Invitaciones
            </NavLink>
          )}
          {user && (
            <>
              <NavLink to="/sessions" className={navLinkClassName}>
                Mis sesiones
              </NavLink>
              <NavLink to="/two-factor" className={navLinkClassName}>
                Verificación en dos pasos
              </NavLink>
              <NavLink to="/forgot-password" className={navLinkClassName}>
                Cambiar contraseña
              </NavLink>
            </>
          )}
        </aside>
        <main className="flex-1 min-h-0 px-4 sm:px-8 md:px-24 lg:px-72 py-6 mx-auto w-full max-h-screen overflow-y-auto">
          <Outlet />
        </main>
      </div>
      <footer className="flex flex-col items-center h-11.25 gap-2 py-4 text-xs text-muted-foreground">
        <PushBrowserHint />
        <div>Pedidos Panadería · MVP</div>
      </footer>
      <Toaster richColors closeButton position="top-center" />
    </div>
  );
}
