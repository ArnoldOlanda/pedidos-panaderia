import { FormEvent, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useRegister } from '../hooks/use-register';
import { toApiError } from '../lib/auth';
import { useAuth } from '../store/auth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

/** The same policy the server applies to the passwords. */
const PASSWORD_MIN_LENGTH = 12;
/** A cheap shape check: the server answers the real validation. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Where the person goes when the account is ready.
 *
 * Only a route of this app is accepted: a `next` that points somewhere else
 * would take the person out of the shop with the session open.
 */
function safeNext(value: string | null): string | null {
  if (!value) return null;
  if (!value.startsWith('/')) return null;
  // A double slash is a full address written without the protocol.
  if (value.startsWith('//')) return null;
  return value;
}

type ClientField = 'name' | 'email' | 'password';

export function RegisterPage() {
  const status = useAuth((s) => s.status);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [clientError, setClientError] = useState<string | null>(null);
  const [clientField, setClientField] = useState<ClientField | null>(null);
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const register = useRegister();

  // The route the person wanted before the account was created: the checkout
  // sends the guest here with `?next=/checkout`.
  const next = safeNext(searchParams.get('next'));

  // The account is ready: the person goes back to the route it wanted. With
  // no `next` the registration hook takes care of it (the catalog).
  useEffect(() => {
    if (status !== 'authenticated') return;
    if (!next) return;
    navigate(next, { replace: true });
  }, [status, next, navigate]);

  // Somebody who already has a session does not register again: the account
  // is created once.
  if (status === 'authenticated') {
    return <Navigate to={next ?? '/catalog'} replace />;
  }

  const pending = register.isPending;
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
    if (!EMAIL_PATTERN.test(email.trim())) {
      setClientError('Escribe un correo válido');
      setClientField('email');
      return;
    }
    if (password.length < PASSWORD_MIN_LENGTH) {
      setClientError(
        `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres`,
      );
      setClientField('password');
      return;
    }
    register.mutate(
      {
        name: name.trim(),
        email: email.trim(),
        password,
        phone: phone.trim(),
        address: address.trim(),
      },
      {
        onError: (err) => {
          const apiErr = toApiError(err);
          setServerMessage(apiErr.message || 'No pudimos crear tu cuenta');
        },
      },
    );
  };

  const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : '/login';

  return (
    <div className="mx-auto w-full max-w-md space-y-6">
      <header className="space-y-2">
        {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Crear una cuenta
        </h1>
        <p className="text-sm text-muted-foreground">
          Crea tu cuenta para hacer pedidos y verlos en un solo lugar.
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
              <FieldLabel htmlFor="email">Correo</FieldLabel>
              <Input
                id="email"
                type="email"
                inputMode="email"
                autoComplete="username"
                placeholder="tucorreo@negocio.com"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              {clientField === 'email' && clientError && (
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
              <FieldLabel htmlFor="phone">Teléfono</FieldLabel>
              <Input
                id="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="999 999 999"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="address">Dirección</FieldLabel>
              <Input
                id="address"
                type="text"
                autoComplete="street-address"
                placeholder="Av. Siempre Viva 742"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
              <FieldDescription>
                La usamos para la entrega a domicilio.
              </FieldDescription>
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

      <p className="text-center text-sm text-muted-foreground">
        ¿Ya tienes una cuenta?{' '}
        <Link
          to={loginHref}
          className="motion-link font-medium text-foreground underline-offset-2 hover:underline"
        >
          Ingresar
        </Link>
      </p>
    </div>
  );
}
