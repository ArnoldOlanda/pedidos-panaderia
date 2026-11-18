import { FormEvent, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useLogin } from '../hooks/use-login';
import { toApiError } from '../lib/auth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const { login, verify, challengeToken, reset } = useLogin();
  const location = useLocation();

  // The layout sends the user here when the session is gone; the reason
  // travels with the navigation state.
  const expiredMessage =
    (location.state as { message?: string } | null)?.message ?? null;

  // A pending challenge means the account has the second factor active: the
  // password was accepted and the code of the app is still missing.
  const needsCode = challengeToken !== null;

  const pending = needsCode ? verify.isPending : login.isPending;
  const submitLabel = pending
    ? needsCode
      ? 'Verificando…'
      : 'Ingresando…'
    : needsCode
      ? 'Verificar'
      : 'Ingresar';

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServerMessage(null);
    login.mutate(
      { email, password },
      {
        onError: (err) => {
          const apiErr = toApiError(err);
          setServerMessage(apiErr.message || 'No pudimos iniciar sesión');
        },
      },
    );
  };

  const handleVerifySubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServerMessage(null);
    verify.mutate(code, {
      onError: (err) => {
        const apiErr = toApiError(err);
        setServerMessage(apiErr.message || 'No pudimos verificar el código');
      },
    });
  };

  const handleBack = () => {
    setServerMessage(null);
    setCode('');
    // The challenge is single use: going back drops it and the person
    // starts over with the email and the password.
    reset();
  };

  if (needsCode) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <form onSubmit={handleVerifySubmit} className="w-full max-w-sm">
          <Card>
            <CardHeader>
              {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
              <h1 className="font-heading text-xl font-semibold tracking-tight">
                Verificación en dos pasos
              </h1>
              <CardDescription>
                Ingresa el código de tu app para confirmar que eres tú.
              </CardDescription>
            </CardHeader>

            <CardContent>
              <div className="space-y-4">
                <div className="space-y-1">
                  <Label htmlFor="code">Código de la app</Label>
                  <Input
                    id="code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]*"
                    maxLength={6}
                    placeholder="123456"
                    required
                    autoFocus
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  />
                </div>
              </div>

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

              <Button
                type="button"
                variant="ghost"
                className="mt-2 w-full"
                disabled={pending}
                onClick={handleBack}
              >
                Volver
              </Button>
            </CardContent>
          </Card>
        </form>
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
              Ingresar al negocio
            </h1>
            <CardDescription>Ingresa con tu correo y contraseña.</CardDescription>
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

              <div className="space-y-1">
                <Label htmlFor="password">Contraseña</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            {expiredMessage && (
              <Alert className="mt-4">{expiredMessage}</Alert>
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
              ¿Olvidaste tu contraseña?{' '}
              <Link
                to="/forgot-password"
                className="font-medium text-foreground underline-offset-2 hover:underline"
              >
                Restablecerla
              </Link>
            </p>
            <p className="mt-4 text-center text-sm text-muted-foreground">
              ¿No tienes una cuenta?{' '}
              <Link
                to="/register"
                className="font-medium text-foreground underline-offset-2 hover:underline"
              >
                Crear una cuenta
              </Link>
            </p>
            <p className="mt-2 text-center text-xs text-muted-foreground">
              Si te invitaron a formar parte del negocio, abre el enlace que te
              enviamos por correo.
            </p>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
