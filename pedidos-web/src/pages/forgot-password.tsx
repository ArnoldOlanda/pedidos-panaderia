import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForgotPassword } from '../hooks/use-forgot-password';
import { toApiError } from '../lib/auth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const forgot = useForgotPassword();

  const pending = forgot.isPending;
  const submitLabel = pending ? 'Enviando…' : 'Enviar enlace';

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
    <div className="min-h-[60vh] flex items-center justify-center">
      <form onSubmit={handleSubmit} className="w-full max-w-sm">
        <Card>
          <CardHeader>
            {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
            <h1 className="font-heading text-xl font-semibold tracking-tight">
              Restablecer tu contraseña
            </h1>
            <CardDescription>
              Escribe el correo con el que ingresas y te enviamos un enlace para
              crear una contraseña nueva.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <div className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="email">Correo</Label>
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
              </div>
            </div>

            {confirmation && (
              <Alert className="mt-4">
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

            <p className="mt-4 text-center text-sm text-muted-foreground">
              ¿Recordaste tu contraseña?{' '}
              <Link
                to="/login"
                className="font-medium text-foreground underline-offset-2 hover:underline"
              >
                Ingresar
              </Link>
            </p>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
