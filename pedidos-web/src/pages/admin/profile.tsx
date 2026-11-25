import { ChevronRight, ClipboardList, KeyRound, MonitorSmartphone, User } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useAuth, type AuthUserRole } from '../../store/auth';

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
 * carries the navigation of the business, and these three are the settings
 * of the account of whoever is signed in.
 */
const PROFILE_OPTIONS = [
  {
    to: '/admin/password',
    icon: KeyRound,
    title: 'Cambiar contraseña',
    description:
      'Reemplaza tu contraseña. Las sesiones abiertas en otros dispositivos se cierran; esta sigue abierta.',
  },
  {
    to: '/admin/sessions',
    icon: MonitorSmartphone,
    title: 'Mis sesiones',
    description:
      'Revoca las sesiones que no reconozcas: la persona que las use ya no podrá ingresar.',
  },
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
      </div>
    </section>
  );
}
