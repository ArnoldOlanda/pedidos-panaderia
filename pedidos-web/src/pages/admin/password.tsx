import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { CredentialsDialog, type ShownCredentials } from '@/components/admin/credentials-dialog';
import { PasswordDialog } from '@/components/admin/password-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Card, CardContent } from '@/components/ui/card';

/**
 * The password of the owner.
 *
 * The owner changes it here, from the panel, without the old password: the
 * session is already open and the password being replaced is usually the
 * one he wants to get rid of.
 *
 * The other sessions end; the one that is making the change stays alive.
 */
export function AdminPasswordPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [shown, setShown] = useState<ShownCredentials | null>(null);

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <header className="space-y-1">
        {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Cambiar tu contraseña
        </h1>
        <p className="text-sm text-muted-foreground">
          Escribe la contraseña que quieres usar a partir de ahora.
        </p>
      </header>

      <Card>
        <CardContent className="space-y-4">
          <Alert>
            <AlertTitle>Lo que pasa cuando la cambias</AlertTitle>
            <AlertDescription>
              La contraseña anterior deja de funcionar y las sesiones abiertas
              en otros dispositivos se cierran. Esta sesión sigue abierta: no
              te vas a quedar fuera del panel.
            </AlertDescription>
          </Alert>

          <button
            type="button"
            onClick={() => {
              setDialogOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <KeyRound aria-hidden="true" className="size-4" />
            Cambiar la contraseña
          </button>
        </CardContent>
      </Card>

      <PasswordDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onSaved={(password) => {
          setShown({
            name: 'tu cuenta',
            email: 'tu correo',
            password,
            sentByMail: false,
          });
        }}
      />

      <CredentialsDialog
        credentials={shown}
        onOpenChange={(open) => {
          if (!open) setShown(null);
        }}
      />
    </section>
  );
}
