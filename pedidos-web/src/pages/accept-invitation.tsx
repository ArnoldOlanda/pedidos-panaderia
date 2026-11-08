import { FormEvent, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAcceptInvitation } from '../hooks/use-accept-invitation';
import { toApiError } from '../lib/auth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** The same policy the server applies. */
const PASSWORD_MIN_LENGTH = 12;

export function AcceptInvitationPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [clientError, setClientError] = useState<string | null>(null);
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const accept = useAcceptInvitation();

  const pending = accept.isPending;
  const submitLabel = pending ? 'Creando tu cuenta…' : 'Aceptar invitación';

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setClientError(null);
    setServerMessage(null);
    if (name.trim().length < 2) {
      setClientError('El nombre debe tener al menos 2 caracteres');
      return;
    }
    if (password.length < PASSWORD_MIN_LENGTH) {
      setClientError(
        `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres`,
      );
      return;
    }
    if (password !== confirmation) {
      setClientError('Las contraseñas no coinciden');
      return;
    }
    accept.mutate(
      { token, password, name: name.trim() },
      {
        onError: (err) => {
          const apiErr = toApiError(err);
          setServerMessage(apiErr.message || 'No pudimos crear tu cuenta');
        },
      },
    );
  };

  if (!token) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Card className="w-full max-w-sm">
          <CardHeader>
            {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
            <h1 className="font-heading text-xl font-semibold tracking-tight">
              La invitación no es válida
            </h1>
            <CardDescription>
              El enlace de invitación no está completo o ya venció. Pide una
              invitación nueva a la persona que administra el negocio.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild className="w-full">
              <Link to="/login">Ir al ingreso</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <form onSubmit={handleSubmit} className="w-full max-w-sm">
        <Card>
          <CardHeader>
            {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
            <h1 className="font-heading text-xl font-semibold tracking-tight">
              Únete al equipo
            </h1>
            <CardDescription>
              Elige tu nombre y tu contraseña para empezar a trabajar con el
              negocio.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <div className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="name">Nombre</Label>
                <Input
                  id="name"
                  type="text"
                  autoComplete="name"
                  minLength={2}
                  required
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="password">Contraseña</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={PASSWORD_MIN_LENGTH}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Usa al menos {PASSWORD_MIN_LENGTH} caracteres y combina letras
                  y números.
                </p>
              </div>

              <div className="space-y-1">
                <Label htmlFor="password-confirmation">Repite la contraseña</Label>
                <Input
                  id="password-confirmation"
                  type="password"
                  autoComplete="new-password"
                  minLength={PASSWORD_MIN_LENGTH}
                  required
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                />
              </div>
            </div>

            {clientError && (
              <Alert variant="destructive" className="mt-4">
                {clientError}
              </Alert>
            )}

            {serverMessage && (
              <Alert variant="destructive" className="mt-4">
                {serverMessage}
              </Alert>
            )}

            <Button type="submit" disabled={pending} className="mt-5 w-full">
              {submitLabel}
            </Button>
            {/* role=status rather than aria-live on the button: a live region has to
                pre-exist and announce its own content change, not the name of the
                control the user just activated. */}
            <span role="status" className="sr-only">
              {pending ? submitLabel : ''}
            </span>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
