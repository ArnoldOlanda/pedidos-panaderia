import { LogOut, User } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '../../store/auth';
import { useLogout } from '../../hooks/use-auth';

/**
 * The badge of the account, in the topbar of the panel.
 *
 * It replaces the button «Salir»: the badge carries who is connected and,
 * when it is opened, the two actions of the account — the profile and
 * leaving. The name is not in the topbar anymore: it is inside the menu,
 * where there is room for it and for the email.
 */
export function AccountMenu() {
  const user = useAuth((s) => s.user);
  const logout = useLogout();

  // Without a session there is no account to show: the panel is behind the
  // door of the team, so this only happens while the context loads.
  if (!user) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="rounded-full bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          aria-label={`Menú de la cuenta de ${user.name}`}
        >
          <User aria-hidden="true" className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuLabel className="flex flex-col items-start gap-0.5">
          <span className="text-sm font-medium text-foreground">
            {user.name}
          </span>
          {user.email && (
            <span className="truncate text-xs font-normal text-muted-foreground">
              {user.email}
            </span>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="px-2 py-2">
          <NavLink to="/admin/profile">
            <User aria-hidden="true" />
            Mi perfil
          </NavLink>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          className="px-2 py-2"
          disabled={logout.isPending}
          onSelect={() => {
            logout.mutate();
          }}
        >
          <LogOut aria-hidden="true" />
          Salir
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
