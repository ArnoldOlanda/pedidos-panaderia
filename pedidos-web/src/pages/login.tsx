import { FormEvent, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useLogin } from '../hooks/use-login';
import { toApiError } from '../lib/auth';
import { useAuth } from '../store/auth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

/**
 * Where the person goes when the account is ready.
 *
 * Only a route of this app is accepted: a `next` that points somewhere else
 * would take the person out of the shop with the session open.
 */
function safeNext(value: string | null): string | null {
  if (!value) return null;
  if (!value.startsWith('/')) return null;
  // `//otro-sitio` is a full address written without the protocol.
  if (value.startsWith('//')) return null;
  return value;
}

/**
 * The two entrances of the app.
 *
 * `buyer` is the door of the shop, for the buyers. `staff` is the door of
 * the panel, for the team of the business: same component, same endpoint,
 * same session and same second factor; only the copy and the destination
 * change.
 */
export type LoginVariant = 'buyer' | 'staff';

export function LoginPage({ variant = 'buyer' }: { variant?: LoginVariant }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const { login, verify, challengeToken, notStaff, reset } = useLogin(
    variant === 'staff' ? 'staff' : 'buyer',
  );
  const isStaffEntry = variant === 'staff';
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const authStatus = useAuth((s) => s.status);

  // The route the person wanted before the session was opened: the checkout
  // sends the guest here with `?next=/checkout`.
  const next = safeNext(searchParams.get('next'));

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
      ? 'Verificar el código'
      : 'Ingresar';

  // The session is open: the person goes back to the route it wanted. With no
  // `next` the login hook takes care of it (the catalog for a buyer, the
  // panel for the team).
  useEffect(() => {
    if (authStatus !== 'authenticated') return;
    // An account that is not of the team stays on the screen, with the
    // explanation: there is no route to send it to.
    if (notStaff) return;
    if (!next) return;
    navigate(next, { replace: true });
  }, [authStatus, notStaff, next, navigate]);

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

  const registerHref = next
    ? `/register?next=${encodeURIComponent(next)}`
    : '/register';

  if (needsCode) {
    return (
      <div className="mx-auto w-full max-w-md space-y-6">
        <header className="space-y-2">
          {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            Verificación en dos pasos
          </h1>
          <p className="text-sm text-muted-foreground">
            Tu cuenta pide un código además de la contraseña. Escribe el de 6
            dígitos que muestra tu app autenticadora.
          </p>
        </header>

        <Card className="motion-card">
          <CardContent>
            <form onSubmit={handleVerifySubmit} className="space-y-4">
              <Field>
                <FieldLabel htmlFor="code">Código de la app</FieldLabel>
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

              <Button
                type="button"
                variant="ghost"
                className="motion-button w-full"
                disabled={pending}
                onClick={handleBack}
              >
                Volver a ingresar
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (notStaff) {
    return (
      <div className="mx-auto w-full max-w-md space-y-6">
        <header className="space-y-2">
          {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            Esta cuenta no es del equipo del negocio
          </h1>
          <p className="text-sm text-muted-foreground">
            Esta entrada es para las personas que trabajan con el negocio. La
            tuya es una cuenta de comprador: puede pedir, ver sus pedidos y
            nada más.
          </p>
        </header>

        <Card className="motion-card">
          <CardContent>
            <Button asChild className="motion-button w-full">
              <Link to="/catalog">Ir a la tienda</Link>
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
          {isStaffEntry ? 'Acceso del equipo' : 'Ingresar'}
        </h1>
        <p className="text-sm text-muted-foreground">
          {isStaffEntry
            ? 'Entra con el correo y la contraseña que te dio el dueño del negocio.'
            : 'Pedidos por encargo, con entrega a domicilio o recojo en tienda.'}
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

            <Field>
              <FieldLabel htmlFor="password">Contraseña</FieldLabel>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>

            {expiredMessage && <Alert>{expiredMessage}</Alert>}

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

      <div className="space-y-2 text-center text-sm text-muted-foreground">
        {/* The team does not register: the owner creates the accounts. */}
        {!isStaffEntry && (
          <p>
            ¿No tienes una cuenta?{' '}
            <Link
              to={registerHref}
              className="motion-link font-medium text-foreground underline-offset-2 hover:underline"
            >
              Crear una cuenta
            </Link>
          </p>
        )}
        <p>
          ¿Olvidaste tu contraseña?{' '}
          <Link
            to="/forgot-password"
            className="motion-link font-medium text-foreground underline-offset-2 hover:underline"
          >
            Restablecerla
          </Link>
        </p>
        {isStaffEntry && (
          <p>
            <Link
              to="/catalog"
              className="motion-link font-medium text-foreground underline-offset-2 hover:underline"
            >
              Volver a la tienda
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
