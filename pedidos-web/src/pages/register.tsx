import { FormEvent, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useRegister } from '../hooks/use-register';
import { toApiError } from '../lib/auth';
import { useAuth } from '../store/auth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** The same policy the server applies to the passwords. */
const PASSWORD_MIN_LENGTH = 12;
/** A cheap shape check: the server answers the real validation. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function RegisterPage() {
  const status = useAuth((s) => s.status);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [clientError, setClientError] = useState<string | null>(null);
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const register = useRegister();

  // Somebody who already has a session does not register again: the account
  // is created once.
  if (status === 'authenticated') {
    return <Navigate to="/catalog" replace />;
  }

  const pending = register.isPending;
  const submitLabel = pending ? 'Creando tu cuenta…' : 'Crear mi cuenta';

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setClientError(null);
    setServerMessage(null);
    if (name.trim().length < 2) {
      setClientError('El nombre debe tener al menos 2 caracteres');
      return;
    }
    if (!EMAIL_PATTERN.test(email.trim())) {
      setClientError('Escribe un correo válido');
      return;
    }
    if (password.length < PASSWORD_MIN_LENGTH) {
      setClientError(
        `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres`,
      );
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

  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <form onSubmit={handleSubmit} className="w-full max-w-sm">
        <Card>
          <CardHeader>
            {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
            <h1 className="font-heading text-xl font-semibold tracking-tight">
              Crear una cuenta
            </h1>
            <CardDescription>
              Regístrate con tu correo para hacer pedidos y verlos en un solo
              lugar.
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
                <Label htmlFor="email">Correo</Label>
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
                <Label htmlFor="phone">Teléfono</Label>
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
              </div>

              <div className="space-y-1">
                <Label htmlFor="address">Dirección</Label>
                <Input
                  id="address"
                  type="text"
                  autoComplete="street-address"
                  placeholder="Av. Siempre Viva 742"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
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

            <p className="mt-4 text-center text-sm text-muted-foreground">
              ¿Ya tienes una cuenta?{' '}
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
