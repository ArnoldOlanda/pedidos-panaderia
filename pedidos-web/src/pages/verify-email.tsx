import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useResendVerification } from '../hooks/use-resend-verification';
import { useVerifyEmail } from '../hooks/use-verify-email';
import { toApiError } from '../lib/auth';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const verify = useVerifyEmail();
  const resend = useResendVerification();

  // The token is single use: the link only confirms the account once. The
  // guard keeps the StrictMode double render (and any re-render) from
  // sending it a second time and failing with "el enlace ya venció".
  const started = useRef(false);
  const [serverMessage, setServerMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    if (started.current) return;
    started.current = true;
    verify.mutate(token, {
      onError: (err) => {
        const apiErr = toApiError(err);
        setServerMessage(
          apiErr.message || 'No pudimos confirmar tu correo',
        );
      },
    });
  }, [token, verify]);

  const confirmed = verify.isSuccess;

  return (
    <div className="mx-auto w-full max-w-md space-y-6">
      <header className="space-y-2">
        {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Confirmar tu correo
        </h1>
        <p className="text-sm text-muted-foreground">
          {token
            ? 'Estamos confirmando el correo de tu cuenta.'
            : 'El enlace de confirmación no está completo. Pide un correo nuevo para confirmar tu cuenta.'}
        </p>
      </header>

      {/* role=status rather than aria-live on the skeleton: a live region has to
          pre-exist and announce its own content change, not the decorative bars. */}
      <span role="status" className="sr-only">
        {verify.isPending ? 'Confirmando tu correo' : ''}
      </span>

      <Card className="motion-card">
        <CardContent className="space-y-4">
          {!token && (
            <Alert>
              <AlertTitle>Falta el enlace</AlertTitle>
              <AlertDescription>
                Abre el enlace completo que te enviamos por correo, o pide que
                te lo enviemos de nuevo.
              </AlertDescription>
            </Alert>
          )}

          {token && verify.isPending && (
            <div className="space-y-2" aria-hidden="true">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          )}

          {token && confirmed && (
            <Alert>
              <AlertTitle>Correo confirmado</AlertTitle>
              <AlertDescription>
                Tu cuenta está verificada. Ya puedes hacer pedidos.
              </AlertDescription>
            </Alert>
          )}

          {serverMessage && (
            <Alert variant="destructive">
              <AlertTitle>No pudimos confirmar tu correo</AlertTitle>
              <AlertDescription>{serverMessage}</AlertDescription>
            </Alert>
          )}

          {!confirmed && (
            <Button
              type="button"
              variant="outline"
              className="motion-button w-full"
              disabled={resend.isPending}
              onClick={() => {
                resend.mutate();
              }}
            >
              {resend.isPending
                ? 'Enviando…'
                : 'Reenviar el correo de confirmación'}
            </Button>
          )}

          {confirmed && (
            <Button asChild className="motion-button w-full">
              <Link to="/catalog">Ver el catálogo</Link>
            </Button>
          )}

          <p className="text-center text-sm text-muted-foreground">
            <Link
              to="/login"
              className="motion-link font-medium text-foreground underline-offset-2 hover:underline"
            >
              Ingresar
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
