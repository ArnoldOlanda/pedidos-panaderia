import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForgotPassword } from '../hooks/use-forgot-password';
import { toApiError } from '../lib/auth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const forgot = useForgotPassword();

  const pending = forgot.isPending;
  const submitLabel = pending ? 'Enviando…' : 'Enviar el enlace';

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServerMessage(null);
    setConfirmation(null);
    forgot.mutate(
      { email },
      {
        onSuccess: (message) => setConfirmation(message),
        onError: (err) => {
          const apiErr = toApiError(err);
          setServerMessage(apiErr.message || 'No pudimos enviar el enlace');
        },
      },
    );
  };

  return (
    <div className="mx-auto w-full max-w-md space-y-6">
      <header className="space-y-2">
        {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Restablecer tu contraseña
        </h1>
        <p className="text-sm text-muted-foreground">
          Escribe el correo con el que ingresas y te enviamos un enlace para
          crear una contraseña nueva.
        </p>
      </header>

      <Card className="motion-card">
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Field>
              <FieldLabel htmlFor="email">Correo</FieldLabel>
              <Input
                id="email"
                type="email"
                inputMode="email"
                autoComplete="username"
                placeholder="tucorreo@negocio.com"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>

            {confirmation && (
              <Alert>
                <div className="space-y-1">
                  <p>{confirmation}</p>
                  <p className="text-xs text-muted-foreground">
                    Revisa también la carpeta de correo no deseado. El enlace
                    vence en 30 minutos.
                  </p>
                </div>
              </Alert>
            )}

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

      <p className="text-center text-sm text-muted-foreground">
        ¿Recordaste tu contraseña?{' '}
        <Link
          to="/login"
          className="motion-link font-medium text-foreground underline-offset-2 hover:underline"
        >
          Ingresar
        </Link>
      </p>
    </div>
  );
}
