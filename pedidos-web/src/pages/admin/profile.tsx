import {
  ChevronRight,
  ClipboardList,
  KeyRound,
  LogOut,
  Mail,
  MonitorSmartphone,
  User,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { toast } from '@/lib/toast';
import { useAuth, type AuthUserRole } from '../../store/auth';
import { usePermissions } from '../../hooks/use-permissions';
import { useForgotPassword, useLogoutAll } from '../../hooks/use-auth';

/** The name of the roles, as the panel shows them. */
const ROLE_LABEL: Record<AuthUserRole, string> = {
  OWNER: 'Dueño',
  EMPLOYEE: 'Empleado',
  BUYER: 'Comprador',
};

/**
 * The settings of the person.
 *
 * They live together in this screen and not in the sidebar: the sidebar
 * carries the navigation of the business, and these are the settings of
 * the account of whoever is signed in.
 */
const PROFILE_OPTIONS = [
  {
    to: '/admin/two-factor',
    icon: ClipboardList,
    title: 'Verificación en dos pasos',
    description:
      'Agrega a tu cuenta el código de 6 dígitos de tu app autenticadora al ingresar.',
  },
];

/**
 * The profile of the person who is signed in.
 *
 * It shows who is connected and groups the personal settings in cards.
 * Each card is clickable in its whole surface, and the screens it opens
 * live inside the panel: the person does not leave it to change a setting
 * of her own account.
 */
export function AdminProfilePage() {
  const user = useAuth((s) => s.user);
  const permissions = usePermissions();
  const logoutAll = useLogoutAll();
  const forgot = useForgotPassword();

  /**
   * The owner changes her password from the panel, without the old one:
   * the session is already open and the password being replaced is usually
   * the one she wants to get rid of.
   *
   * The rest of the team does it with the link that arrives by mail: the
   * panel screen of the password belongs to the owner, and sending the link
   * is the way to prove that the mail reaches the account.
   */
  const changesPasswordHere = permissions.canManageStaff;

  return (
    <section className="space-y-6">
      <header className="space-y-1">
        {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Mi perfil
        </h1>
        <p className="text-sm text-muted-foreground">
          Tu cuenta y las configuraciones personales de esta cuenta.
        </p>
      </header>

      {user && (
        <Card>
          <CardContent className="flex flex-wrap items-center gap-4">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted">
              <User aria-hidden="true" className="size-6 text-muted-foreground" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-heading text-lg font-semibold">{user.name}</p>
              {user.email && (
                <p className="truncate text-sm text-muted-foreground">
                  {user.email}
                </p>
              )}
            </div>
            <Badge variant="secondary">{ROLE_LABEL[user.role]}</Badge>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {/* The password. The same card for everybody: what changes is how
            the new password is set. */}
        <Card
          className={
            changesPasswordHere
              ? 'relative transition-colors hover:bg-accent/40'
              : undefined
          }
        >
          <CardHeader>
            <div className="flex size-9 items-center justify-center rounded-lg bg-muted">
              <KeyRound aria-hidden="true" className="size-4 text-muted-foreground" />
            </div>
            <CardTitle>
              <h2 className="flex items-center gap-1.5">
                {changesPasswordHere ? (
                  <Link
                    to="/admin/password"
                    className="after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    Cambiar contraseña
                  </Link>
                ) : (
                  'Cambiar contraseña'
                )}
                {changesPasswordHere && (
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 text-muted-foreground"
                  />
                )}
              </h2>
            </CardTitle>
            <CardDescription>
              {changesPasswordHere
                ? 'Reemplaza tu contraseña. Las sesiones abiertas en otros dispositivos se cierran; esta sigue abierta.'
                : 'Te enviamos un enlace a tu correo para elegir una contraseña nueva.'}
            </CardDescription>
          </CardHeader>
          {!changesPasswordHere && user?.email && (
            <CardContent>
              <Button
                type="button"
                variant="outline"
                disabled={forgot.isPending}
                onClick={() => {
                  forgot.mutate(
                    { email: user.email as string },
                    {
                      onSuccess: () => {
                        toast.success(
                          'Te enviamos el enlace a tu correo para cambiar la contraseña',
                        );
                      },
                      onError: (err) => {
                        toast.error(err, {
                          fallback: 'No pudimos enviar el enlace a tu correo',
                        });
                      },
                    },
                  );
                }}
              >
                <Mail aria-hidden="true" />
                {forgot.isPending ? 'Enviando…' : 'Recibir el enlace por correo'}
              </Button>
            </CardContent>
          )}
        </Card>

        {PROFILE_OPTIONS.map((option) => {
          const Icon = option.icon;
          return (
            <Card
              key={option.to}
              className="relative transition-colors hover:bg-accent/40"
            >
              <CardHeader>
                <div className="flex size-9 items-center justify-center rounded-lg bg-muted">
                  <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
                </div>
                <CardTitle>
                  {/* A real h2, not the title alone: the card needs a
                      heading element so the screen reader can name it. */}
                  <h2 className="flex items-center gap-1.5">
                    {/* The link stretches over the whole card: the card is
                        the click target, and the anchor keeps the focus
                        ring, the middle click and the keyboard. */}
                    <Link
                      to={option.to}
                      className="after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      {option.title}
                    </Link>
                    <ChevronRight
                      aria-hidden="true"
                      className="size-4 text-muted-foreground"
                    />
                  </h2>
                </CardTitle>
                <CardDescription>{option.description}</CardDescription>
              </CardHeader>
            </Card>
          );
        })}

        {/*
          This one is not a screen: it is an action. The card carries the
          button instead of a link, because closing the sessions does not
          take the person anywhere else — it ends the session she has, and
          the login screen is what comes after.
        */}
        <Card>
          <CardHeader>
            <div className="flex size-9 items-center justify-center rounded-lg bg-muted">
              <MonitorSmartphone
                aria-hidden="true"
                className="size-4 text-muted-foreground"
              />
            </div>
            <CardTitle>
              <h2>Cerrar todas las sesiones</h2>
            </CardTitle>
            <CardDescription>
              Cierra la sesión en todos los dispositivos, incluido este. Vas a
              volver a la pantalla de ingreso.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              type="button"
              variant="outline"
              disabled={logoutAll.isPending}
              onClick={() => {
                logoutAll.mutate();
              }}
            >
              <LogOut aria-hidden="true" />
              {logoutAll.isPending
                ? 'Cerrando…'
                : 'Cerrar todas las sesiones'}
            </Button>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
