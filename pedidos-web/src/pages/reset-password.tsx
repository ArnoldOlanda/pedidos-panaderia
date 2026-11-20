import { FormEvent, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useResetPassword } from '../hooks/use-reset-password';
import { toApiError } from '../lib/auth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

/** The same policy the server applies. */
const PASSWORD_MIN_LENGTH = 12;

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [clientError, setClientError] = useState<string | null>(null);
  const [clientField, setClientField] = useState<
    'password' | 'confirmation' | null
  >(null);
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const reset = useResetPassword();

  const pending = reset.isPending;
  const submitLabel = pending ? 'Guardando…' : 'Guardar la contraseña';

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setClientError(null);
    setClientField(null);
    setServerMessage(null);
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
    reset.mutate(
      { token, password },
      {
        onError: (err) => {
          const apiErr = toApiError(err);
          setServerMessage(apiErr.message || 'No pudimos actualizar tu contraseña');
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
            El enlace no es válido
          </h1>
          <p className="text-sm text-muted-foreground">
            El enlace para restablecer tu contraseña no está completo o ya
            venció.
          </p>
        </header>

        <Card className="motion-card">
          <CardContent>
            <Button asChild className="motion-button w-full">
              <Link to="/forgot-password">Pedir un enlace nuevo</Link>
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
          Crea tu contraseña nueva
        </h1>
        <p className="text-sm text-muted-foreground">
          Usa al menos {PASSWORD_MIN_LENGTH} caracteres y combina letras y
          números.
        </p>
      </header>

      <Card className="motion-card">
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Field>
              <FieldLabel htmlFor="password">Contraseña nueva</FieldLabel>
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                minLength={PASSWORD_MIN_LENGTH}
                required
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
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
