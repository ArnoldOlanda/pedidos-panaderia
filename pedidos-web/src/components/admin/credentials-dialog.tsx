import { Copy } from 'lucide-react';
import { FormDialog } from '@/components/records/form-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { toast } from '@/lib/toast';

/**
 * The credentials of an account, as they are shown once.
 *
 * The password is in clear text because it is the only moment in which it
 * can be read: only its hash is stored, and it is never read back.
 */
export interface ShownCredentials {
  name: string;
  email: string;
  password: string;
  /** Whether the mail with the credentials was sent. */
  sentByMail: boolean;
}

/**
 * The dialog that shows a password one single time.
 *
 * It is shared by the two places where a password comes out of the server:
 * the creation of an account and the change of a password.
 */
export function CredentialsDialog({
  credentials,
  onOpenChange,
}: {
  credentials: ShownCredentials | null;
  onOpenChange: (open: boolean) => void;
}) {
  const copy = () => {
    if (!credentials) return;
    void navigator.clipboard.writeText(credentials.password);
    toast.success('Contraseña copiada');
  };

  return (
    <FormDialog
      open={credentials !== null}
      onOpenChange={onOpenChange}
      title="Credenciales de acceso"
      description={credentials ? `Cuenta de ${credentials.email}` : undefined}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={copy}>
            <Copy aria-hidden="true" />
            Copiar contraseña
          </Button>
          <Button type="button" onClick={() => onOpenChange(false)}>
            Listo
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <Alert>
          <AlertTitle>Esta contraseña se muestra una sola vez</AlertTitle>
          <AlertDescription>
            {credentials?.sentByMail
              ? 'También se la mandamos por correo. Cópiala igual y entrégasela a la persona.'
              : 'No se mandó ningún correo. Cópiala y entrégasela a la persona: después no vuelve a estar disponible.'}
          </AlertDescription>
        </Alert>

        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">
            Contraseña de {credentials?.name}
          </p>
          <p className="font-mono text-base break-all">{credentials?.password}</p>
        </div>
      </div>
    </FormDialog>
  );
}
