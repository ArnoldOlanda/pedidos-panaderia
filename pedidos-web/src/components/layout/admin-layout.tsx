import { useEffect, useRef, useState } from 'react';
import {
  ChefHat,
  ClipboardList,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MonitorSmartphone,
  Package,
  PackageSearch,
  ShoppingBasket,
  ShoppingCart,
  Truck,
  Users,
  X,
} from 'lucide-react';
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
import { useAuth } from '../../store/auth';
import { usePermissions } from '../../hooks/use-permissions';
import { useLogout } from '../../hooks/use-auth';
import { useOrderAlert } from '../../hooks/use-order-alert';
import { primeAlertSound } from '../../lib/alert-sound';
import { OrderAlertSoundToggle } from '../order-alert-sound-toggle';
import { StaffPushToggle } from '../staff-push-toggle';

// The aside and the toggler share this id so the toggler's
// `aria-controls` always points at a real element, even when the
// sidebar is rendered off-screen on mobile.
const SIDEBAR_ID = 'admin-sidebar';

/**
 * The navigation of the panel.
 *
 * Each entry is an icon and a name. The icon carries the meaning on the
 * narrow screens, where the drawer shows the icons alone; the name is
 * always there for the screen readers and for the wide screens.
 */
const NAV_ITEMS = [
  {
    to: '/admin/panel',
    label: 'Panel',
    icon: LayoutDashboard,
    /** The permission the route needs; without it the entry is not shown. */
    permission: 'canManageCatalog' as const,
  },
  {
    to: '/admin/orders',
    label: 'Pedidos',
    icon: ClipboardList,
    /** The permission the route needs; without it the entry is not shown. */
    permission: 'canManageOrders' as const,
  },
  {
    to: '/admin/products',
    label: 'Catálogo',
    icon: Package,
    permission: 'canPublishProducts' as const,
  },
  {
    to: '/admin/recipes',
    label: 'Recetas',
    icon: ChefHat,
    permission: 'canManageCatalog' as const,
  },
  {
    to: '/admin/ingredients',
    label: 'Insumos',
    icon: ShoppingBasket,
    permission: 'canManageCatalog' as const,
  },
  {
    to: '/admin/purchases',
    label: 'Compras',
    icon: ShoppingCart,
    permission: 'canManageCatalog' as const,
  },
  {
    to: '/admin/suppliers',
    label: 'Proveedores',
    icon: Truck,
    permission: 'canManageCatalog' as const,
  },
  {
    to: '/admin/inventory',
    label: 'Inventario',
    icon: PackageSearch,
    permission: 'canManageCatalog' as const,
  },
  {
    to: '/admin/users',
    label: 'Usuarios',
    icon: Users,
    permission: 'canManageStaff' as const,
  },
];

/**
 * The administrative view of the bakery.
 *
 * Here the staff work: the sidebar carries the navigation of the business
 * and the cart does not appear at all. The public view is one link away,
 * at the bottom of the sidebar.
 */
export function AdminLayout() {
  const user = useAuth((s) => s.user);
  const expired = useAuth((s) => s.expired);
  const acknowledgeExpiry = useAuth((s) => s.acknowledgeExpiry);
  const permissions = usePermissions();
  const logout = useLogout();
  const navigate = useNavigate();
  const location = useLocation();

  const [open, setOpen] = useState(false);
  const togglerRef = useRef<HTMLButtonElement>(null);
  const asideRef = useRef<HTMLElement>(null);

  // The alert of a new order: it is mounted here and not in the board, so
  // it reaches the person from any screen of the panel.
  useOrderAlert();

  // Browsers only let a sound play after the person has interacted with
  // the page. The first click or key press of the session primes the audio
  // so the beep of a new order is heard even without a click after that.
  useEffect(() => {
    const prime = () => primeAlertSound();
    window.addEventListener('pointerdown', prime, { once: true });
    window.addEventListener('keydown', prime, { once: true });
    return () => {
      window.removeEventListener('pointerdown', prime);
      window.removeEventListener('keydown', prime);
    };
  }, []);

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
  //
  // On the wide screens the sidebar is a rail of icons: the icon leads and
  // the name sits under it, small. On the narrow one it is a drawer with the
  // icon and the name in a row, where there is room to read them.
  const navLinkClassName = ({ isActive }: Pick<NavLinkRenderProps, 'isActive'>) =>
    cn(
      'flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
      'lg:flex-col lg:gap-1 lg:px-2 lg:py-2.5 lg:text-center lg:text-xs',
      isActive
        ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
        : 'text-muted-foreground',
    );

  return (
    <div className="flex h-screen max-h-screen flex-col bg-background text-foreground">
      <header className="flex h-13 items-center justify-between gap-3 border-b border-border bg-card px-4">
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
          <Link to="/admin/orders" className="font-semibold text-primary">
            Pedidos Panadería
          </Link>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <StaffPushToggle />
          <OrderAlertSoundToggle />
          {user && <span className="text-muted-foreground">{user.name}</span>}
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
        </div>
      </header>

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

      <div className="flex min-h-0 flex-1">
        <aside
          ref={asideRef}
          id={SIDEBAR_ID}
          data-state={open ? 'open' : 'closed'}
          aria-label="Navegación del panel"
          aria-modal={open ? true : undefined}
          className={cn(
            'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-sidebar-border bg-sidebar p-3',
            'transition-transform duration-200 ease-in-out',
            'lg:static lg:z-auto lg:w-20',
            open ? 'translate-x-0' : '-translate-x-full',
            'lg:translate-x-0',
          )}
        >
          <nav className="flex flex-col gap-1" aria-label="Secciones del panel">
            {NAV_ITEMS.filter((item) => permissions[item.permission]).map(
              (item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={navLinkClassName}
                    title={item.label}
                  >
                    <Icon aria-hidden="true" className="size-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              },
            )}
          </nav>

          <div className="mt-auto flex flex-col gap-1 border-t border-sidebar-border pt-3">
            <NavLink to="/catalog" className={navLinkClassName} title="Ver la tienda">
              <ShoppingBasket aria-hidden="true" className="size-4 shrink-0" />
              <span>Ver la tienda</span>
            </NavLink>
            {user && (
              <>
                <NavLink to="/admin/password" className={navLinkClassName} title="Cambiar contraseña">
                  <KeyRound aria-hidden="true" className="size-4 shrink-0" />
                  <span>Cambiar contraseña</span>
                </NavLink>
                <NavLink to="/sessions" className={navLinkClassName} title="Mis sesiones">
                  <MonitorSmartphone aria-hidden="true" className="size-4 shrink-0" />
                  <span>Mis sesiones</span>
                </NavLink>
                <NavLink
                  to="/two-factor"
                  className={navLinkClassName}
                  title="Verificación en dos pasos"
                >
                  <ClipboardList aria-hidden="true" className="size-4 shrink-0" />
                  <span>Verificación en dos pasos</span>
                </NavLink>
              </>
            )}
          </div>
        </aside>
        {/* `mx-auto` centers the column: the main is a flex item with a
            `max-w-7xl` cap, so without the auto margins the leftover space
            of a wide screen stays on the right and the CRUD screens end up
            pushed against the sidebar instead of in the middle. The public
            layout centers its main the same way. */}
        <main className="mx-auto min-h-0 w-full max-w-7xl flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-10">
          <Outlet />
        </main>
      </div>
      <Toaster richColors closeButton position="top-center" />
    </div>
  );
}
