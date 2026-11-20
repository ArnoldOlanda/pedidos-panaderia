import { FormEvent, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAcceptInvitation } from '../hooks/use-accept-invitation';
import { toApiError } from '../lib/auth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

/** The same policy the server applies. */
const PASSWORD_MIN_LENGTH = 12;

type ClientField = 'name' | 'password' | 'confirmation';

export function AcceptInvitationPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [clientError, setClientError] = useState<string | null>(null);
  const [clientField, setClientField] = useState<ClientField | null>(null);
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const accept = useAcceptInvitation();

  const pending = accept.isPending;
  const submitLabel = pending ? 'Creando tu cuenta…' : 'Crear la cuenta';

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setClientError(null);
    setClientField(null);
    setServerMessage(null);
    if (name.trim().length < 2) {
      setClientError('El nombre debe tener al menos 2 caracteres');
      setClientField('name');
      return;
    }
    if (password.length < PASSWORD_MIN_LENGTH) {
      setClientError(
        `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres`,
      );
      setClientField('password');
      return;
    }
    if (password !== confirmation) {
      setClientError('Las contraseñas no coinciden');
      setClientField('confirmation');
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
      <div className="mx-auto w-full max-w-md space-y-6">
        <header className="space-y-2">
          {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            La invitación no es válida
          </h1>
          <p className="text-sm text-muted-foreground">
            El enlace de invitación no está completo o ya venció. Pide una
            invitación nueva a la persona que administra el negocio.
          </p>
        </header>

        <Card className="motion-card">
          <CardContent>
            <Button asChild className="motion-button w-full">
              <Link to="/login">Ir al ingreso</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-md space-y-6">
      <header className="space-y-2">
        {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Únete al equipo
        </h1>
        <p className="text-sm text-muted-foreground">
          Elige tu nombre y tu contraseña para empezar a trabajar con el
          negocio.
        </p>
      </header>

      <Card className="motion-card">
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Field>
              <FieldLabel htmlFor="name">Nombre</FieldLabel>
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
              {clientField === 'name' && clientError && (
                <FieldError>{clientError}</FieldError>
              )}
            </Field>

            <Field>
              <FieldLabel htmlFor="password">Contraseña</FieldLabel>
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                minLength={PASSWORD_MIN_LENGTH}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <FieldDescription>
                Usa al menos {PASSWORD_MIN_LENGTH} caracteres y combina letras
                y números.
              </FieldDescription>
              {clientField === 'password' && clientError && (
                <FieldError>{clientError}</FieldError>
              )}
            </Field>

            <Field>
              <FieldLabel htmlFor="password-confirmation">
                Repite la contraseña
              </FieldLabel>
              <Input
                id="password-confirmation"
                type="password"
                autoComplete="new-password"
                minLength={PASSWORD_MIN_LENGTH}
                required
                value={confirmation}
                onChange={(e) => setConfirmation(e.target.value)}
              />
              {clientField === 'confirmation' && clientError && (
                <FieldError>{clientError}</FieldError>
              )}
            </Field>

            {serverMessage && (
              <Alert variant="destructive">{serverMessage}</Alert>
            )}

            <Button
              type="submit"
              disabled={pending}
              className="motion-button w-full"
            >
              {submitLabel}
            </Button>
            {/* role=status rather than aria-live on the button: a live region has to
                pre-exist and announce its own content change, not the name of the
                control the user just activated. */}
            <span role="status" className="sr-only">
              {pending ? submitLabel : ''}
            </span>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
