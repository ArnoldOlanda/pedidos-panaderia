import { FormEvent, useState } from 'react';
import { useCreateInvitation } from '../../hooks/use-create-invitation';
import { toApiError } from '../../lib/auth';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export function VendorInvitationsPage() {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'EMPLOYEE' | 'OWNER'>('EMPLOYEE');
  const [clientError, setClientError] = useState<string | null>(null);
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const create = useCreateInvitation();

  const pending = create.isPending;
  const submitLabel = pending ? 'Enviando…' : 'Enviar invitación';

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setClientError(null);
    setServerMessage(null);
    setSentTo(null);
    if (!email.includes('@')) {
      setClientError('Escribe un correo válido');
      return;
    }
    create.mutate(
      { email: email.trim(), role },
      {
        onSuccess: (invitation) => {
          setSentTo(invitation.email);
          setEmail('');
        },
        onError: (err) => {
          const apiErr = toApiError(err);
          setServerMessage(apiErr.message || 'No pudimos enviar la invitación');
        },
      },
    );
  };

  return (
    <section className="space-y-6">
      <header className="space-y-1">
        {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
        <h1 className="font-heading text-2xl font-semibold">Invitaciones</h1>
        <p className="text-sm text-muted-foreground">
          Invita a las personas que trabajan con el negocio. Ellas eligen su
          contraseña desde el enlace que reciben por correo.
        </p>
      </header>

      <form onSubmit={handleSubmit}>
        <Card>
          <CardHeader>
            {/* A real h2, not CardTitle: CardTitle renders a div, which would leave the section without a heading element. */}
            <h2 className="font-heading text-lg font-semibold">Enviar una invitación</h2>
            <CardDescription>
              El enlace de invitación vence en 7 días y solo se puede usar una
              vez.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="invitation-email">Correo</Label>
              <Input
                id="invitation-email"
                type="email"
                inputMode="email"
                autoComplete="off"
                placeholder="persona@negocio.com"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="invitation-role">Rol</Label>
              <Select value={role} onValueChange={(value) => setRole(value as 'EMPLOYEE' | 'OWNER')}>
                <SelectTrigger id="invitation-role" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="EMPLOYEE">Empleado</SelectItem>
                  <SelectItem value="OWNER">Dueño</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {clientError && (
              <Alert variant="destructive">
                <AlertTitle>{clientError}</AlertTitle>
              </Alert>
            )}

            {serverMessage && (
              <Alert variant="destructive">
                <AlertTitle>{serverMessage}</AlertTitle>
              </Alert>
            )}

            {sentTo && (
              <Alert>
                <AlertTitle>Invitación enviada</AlertTitle>
                <AlertDescription>
                  Enviamos el enlace a {sentTo}. La persona elige su contraseña
                  con ese enlace.
                </AlertDescription>
              </Alert>
            )}

            <Button type="submit" disabled={pending}>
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
    </section>
  );
}
