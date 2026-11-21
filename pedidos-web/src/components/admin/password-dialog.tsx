import { useEffect, useState } from 'react';
import { FormDialog } from '@/components/records/form-dialog';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useChangeOwnPassword } from '@/hooks/use-auth';
import { useSetUserPassword } from '@/hooks/use-users';
import { toApiError } from '@/lib/api';
import { generatePassword } from '@/lib/users';

const PASSWORD_MIN_LENGTH = 12;

/**
 * The dialog to set a password.
 *
 * It serves the two cases of the panel: the owner changing **his own**
 * password, and the owner setting the password of a member of the team.
 * The difference is the endpoint and the mail: the own password is not
 * mailed to oneself, and the one of the team can be.
 */
export function PasswordDialog({
  open,
  onOpenChange,
  /** The member of the team whose password is being set. */
  userId,
  userName,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When it is missing, the password is the one of the signed in account. */
  userId?: string;
  userName?: string;
  /** Called with the password, so the caller can show it once. */
  onSaved: (password: string, sentByMail: boolean) => void;
}) {
  const [password, setPassword] = useState('');
  const [sendEmail, setSendEmail] = useState(true);
  const [clientError, setClientError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const setTeamPassword = useSetUserPassword();
  const changeOwnPassword = useChangeOwnPassword();
  const isTeam = Boolean(userId);
  const isSubmitting = isTeam
    ? setTeamPassword.isPending
    : changeOwnPassword.isPending;

  // Every time the dialog opens it starts from scratch: the password of the
  // last time is not still on the screen.
  useEffect(() => {
    if (!open) return;
    setPassword('');
    setSendEmail(true);
    setClientError(null);
    setServerError(null);
  }, [open]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setClientError(null);
    setServerError(null);

    // The owner writes the password, so it has to be a password and not an
    // empty field: an empty one is the server generating it, and that only
    // makes sense for the team.
    if (password.trim().length > 0 && password.length < PASSWORD_MIN_LENGTH) {
      setClientError(
        `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres`,
      );
      return;
    }

    if (isTeam && userId) {
      setTeamPassword.mutate(
        {
          id: userId,
          ...(password.trim() ? { password } : {}),
          sendEmail,
        },
        {
          onSuccess: (result) => {
            onOpenChange(false);
            onSaved(result.password, sendEmail);
          },
          onError: (err) => {
            setServerError(
              toApiError(err).message || 'No pudimos cambiar la contraseña',
            );
          },
        },
      );
      return;
    }

    if (!password.trim()) {
      setClientError('Escribe la contraseña que quieres usar');
      return;
    }

    changeOwnPassword.mutate(
      { newPassword: password },
      {
        onSuccess: () => {
          onOpenChange(false);
          onSaved(password, false);
        },
        onError: (err) => {
          setServerError(
            toApiError(err).message || 'No pudimos cambiar tu contraseña',
          );
        },
      },
    );
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isTeam ? `Contraseña de ${userName}` : 'Cambiar tu contraseña'}
      description={
        isTeam
          ? 'La contraseña que estaba en uso deja de funcionar y las sesiones abiertas se cierran.'
          : 'La contraseña que usás deja de funcionar. Las otras sesiones abiertas se cierran; esta sigue.'
      }
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="change-password-form" disabled={isSubmitting}>
            {isSubmitting ? 'Guardando…' : 'Guardar contraseña'}
          </Button>
        </div>
      }
    >
      <form id="change-password-form" onSubmit={handleSubmit} className="space-y-4">
        <Field>
          <FieldLabel htmlFor="change-password">Nueva contraseña</FieldLabel>
          <div className="flex items-center gap-2">
            <Input
              id="change-password"
              type="text"
              autoComplete="new-password"
              minLength={PASSWORD_MIN_LENGTH}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {isTeam && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setPassword(generatePassword());
                }}
              >
                Generar
              </Button>
            )}
          </div>
          <FieldDescription>
            {isTeam
              ? `Déjala vacía para que la contraseña la genere el servidor. Si la escribes, debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`
              : `Debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`}
          </FieldDescription>
        </Field>

        {isTeam && (
          <div className="flex items-start gap-2">
            <input
              id="change-password-send-email"
              type="checkbox"
              className="mt-0.5 size-4 accent-primary"
              checked={sendEmail}
              onChange={(e) => setSendEmail(e.target.checked)}
            />
            <Label
              htmlFor="change-password-send-email"
              className="font-normal leading-snug"
            >
              Enviar las credenciales por correo
            </Label>
          </div>
        )}

        {clientError && <Alert variant="destructive">{clientError}</Alert>}

        {serverError && <Alert variant="destructive">{serverError}</Alert>}

        {/* role=status rather than aria-live on the button: a live region has
            to pre-exist and announce its own content change, not the name of
            the control the person just activated. */}
        <span role="status" className="sr-only">
          {isSubmitting ? 'Guardando…' : ''}
        </span>
      </form>
    </FormDialog>
  );
}
