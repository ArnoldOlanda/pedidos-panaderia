import { useEffect, useState } from 'react';
import { Copy, KeyRound, Pencil, Plus, Power, PowerOff } from 'lucide-react';
import { useUsers } from '../../hooks/use-users';
import { useCreateUser } from '../../hooks/use-create-user';
import { useUpdateUser } from '../../hooks/use-update-user';
import { useSendCredentials } from '../../hooks/use-send-credentials';
import { toApiError } from '../../lib/api';
import { generatePassword, type StaffRole, type UserView } from '../../lib/users';
import { toast } from '../../lib/toast';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FormDialog } from '@/components/records/form-dialog';
import { ResponsiveRecordList } from '@/components/records/responsive-record-list';
import type { RecordColumn } from '@/components/records/responsive-record-list';
import { Skeleton } from '@/components/ui/skeleton';

/** The same policy the server applies. */
const PASSWORD_MIN_LENGTH = 12;

/** The name of the roles, as the panel shows them. */
const ROLE_LABEL: Record<StaffRole, string> = {
  OWNER: 'Dueño',
  EMPLOYEE: 'Empleado',
};

/** The values of the form of the creation. */
interface CreateUserValues {
  name: string;
  email: string;
  role: StaffRole;
  phone: string;
  address: string;
  /** Empty when the server has to generate the password. */
  password: string;
  sendEmail: boolean;
}

/** The values of the form of the edit. */
interface EditUserValues {
  name: string;
  role: StaffRole;
  phone: string;
  address: string;
}

/** The credentials that are shown once, right after they are created. */
interface ShownCredentials {
  name: string;
  email: string;
  password: string;
  /** Whether the mail with the credentials was sent. */
  sentByMail: boolean;
}

/**
 * The message of a refusal, as the owner reads it.
 *
 * The message of the server comes first: it says why the account could not
 * be created or changed. The fallback is only for the answer that does not
 * carry one.
 */
function errorText(err: unknown, fallback: string): string {
  const apiErr = toApiError(err);
  if (apiErr.message && apiErr.message.trim()) return apiErr.message;
  if (apiErr.status === 409) return 'Ya existe una cuenta con ese correo';
  return fallback;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Nunca';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('es-PE', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

/**
 * The screen of the team of the business.
 *
 * The owner creates the accounts of the people who work with the bakery,
 * hands them over the credentials and keeps them active or inactive. The
 * password comes back only once, at the creation or when new credentials
 * are sent: that is why it is shown on the screen, with a warning.
 */
export function AdminUsersPage() {
  const usersQuery = useUsers();
  const create = useCreateUser();
  const update = useUpdateUser();
  const send = useSendCredentials();

  const [createOpen, setCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserView | null>(null);
  const [credentialsTarget, setCredentialsTarget] = useState<UserView | null>(null);
  const [shownCredentials, setShownCredentials] = useState<ShownCredentials | null>(
    null,
  );
  const [pageError, setPageError] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  const users = usersQuery.data ?? [];

  const handleCreate = (values: CreateUserValues) => {
    setCreateError(null);
    create.mutate(
      {
        name: values.name.trim(),
        email: values.email.trim(),
        role: values.role,
        ...(values.phone.trim() ? { phone: values.phone.trim() } : {}),
        ...(values.address.trim() ? { address: values.address.trim() } : {}),
        ...(values.password ? { password: values.password } : {}),
        sendEmail: values.sendEmail,
      },
      {
        onSuccess: (result) => {
          setCreateOpen(false);
          setShownCredentials({
            name: result.user.name,
            email: result.user.email ?? values.email.trim(),
            password: result.password,
            sentByMail: values.sendEmail,
          });
        },
        onError: (err) => {
          setCreateError(errorText(err, 'No pudimos crear la cuenta'));
        },
      },
    );
  };

  const handleEdit = (user: UserView, values: EditUserValues) => {
    setEditError(null);
    update.mutate(
      {
        id: user.id,
        input: {
          name: values.name.trim(),
          role: values.role,
          // An empty field takes the value away: the API stores a null.
          phone: values.phone.trim() || null,
          address: values.address.trim() || null,
        },
      },
      {
        onSuccess: () => {
          setEditingUser(null);
        },
        onError: (err) => {
          setEditError(errorText(err, 'No pudimos actualizar la cuenta'));
        },
      },
    );
  };

  const handleToggleActive = (user: UserView) => {
    setPageError(null);
    update.mutate(
      { id: user.id, input: { isActive: !user.isActive } },
      {
        onError: (err) => {
          setPageError(
            errorText(err, 'No pudimos cambiar el estado de la cuenta'),
          );
        },
      },
    );
  };

  const handleSendCredentials = () => {
    const target = credentialsTarget;
    if (!target) return;
    setPageError(null);
    send.mutate(target.id, {
      onSuccess: (result) => {
        setCredentialsTarget(null);
        setShownCredentials({
          name: target.name,
          email: target.email ?? '',
          password: result.password,
          sentByMail: true,
        });
      },
      onError: (err) => {
        setCredentialsTarget(null);
        setPageError(errorText(err, 'No pudimos enviar las credenciales'));
      },
    });
  };

  const columns: RecordColumn<UserView>[] = [
    {
      key: 'name',
      header: 'Nombre',
      className: 'text-foreground',
      render: (user) => user.name,
    },
    {
      key: 'email',
      header: 'Correo',
      className: 'text-muted-foreground',
      render: (user) => user.email ?? '—',
    },
    {
      key: 'role',
      header: 'Rol',
      render: (user) => ROLE_LABEL[user.role],
    },
    {
      key: 'state',
      header: 'Estado',
      render: (user) =>
        user.isActive ? (
          <Badge>Activo</Badge>
        ) : (
          <Badge variant="destructive">Desactivado</Badge>
        ),
    },
    {
      key: 'lastLogin',
      header: 'Último ingreso',
      className: 'text-muted-foreground',
      render: (user) => formatDateTime(user.lastLoginAt),
    },
    {
      key: 'actions',
      header: 'Acciones',
      headerClassName: 'text-right',
      render: (user) => (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setEditError(null);
              setEditingUser(user);
            }}
          >
            <Pencil aria-hidden="true" />
            Editar
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={update.isPending}
            onClick={() => {
              handleToggleActive(user);
            }}
          >
            {user.isActive ? (
              <>
                <PowerOff aria-hidden="true" />
                Desactivar
              </>
            ) : (
              <>
                <Power aria-hidden="true" />
                Activar
              </>
            )}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={send.isPending || !user.email}
            onClick={() => {
              setPageError(null);
              setCredentialsTarget(user);
            }}
          >
            <KeyRound aria-hidden="true" />
            Mandar credenciales
          </Button>
        </div>
      ),
    },
  ];

  return (
    <section className="space-y-6">
      <header className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
          <h1 className="font-heading text-2xl font-semibold">Usuarios</h1>
          <p className="text-sm text-muted-foreground">
            Las cuentas de las personas que trabajan con el negocio. La
            contraseña se escribe o se genera, y se muestra una sola vez.
          </p>
        </div>
        <Button
          type="button"
          onClick={() => {
            setPageError(null);
            setCreateError(null);
            setCreateOpen(true);
          }}
        >
          <Plus aria-hidden="true" />
          Agregar usuario
        </Button>
      </header>

      {pageError && (
        <Alert variant="destructive">
          <AlertTitle>{pageError}</AlertTitle>
        </Alert>
      )}

      {/* role=status rather than aria-live on the skeleton: a live region has to
          pre-exist and announce its own content change, not the decorative bars. */}
      <span role="status" className="sr-only">
        {usersQuery.isLoading ? 'Cargando usuarios' : ''}
      </span>

      {usersQuery.isLoading && (
        <div aria-hidden="true" className="space-y-3">
          <Card>
            <CardContent className="space-y-3">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
            </CardContent>
          </Card>
        </div>
      )}

      {!usersQuery.isLoading && usersQuery.isError && (
        <Alert variant="destructive">
          <AlertTitle>No pudimos cargar los usuarios</AlertTitle>
          <AlertDescription>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void usersQuery.refetch();
              }}
            >
              Reintentar
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {!usersQuery.isLoading && !usersQuery.isError && users.length === 0 && (
        <Card className="text-muted-foreground">
          <CardContent className="space-y-1">
            <p>Todavía no hay cuentas del equipo.</p>
            <p className="text-sm">
              Usa «Agregar usuario» para crear la primera.
            </p>
          </CardContent>
        </Card>
      )}

      {!usersQuery.isLoading && !usersQuery.isError && users.length > 0 && (
        <ResponsiveRecordList
          records={users}
          columns={columns}
          getRowKey={(user) => user.id}
          renderCard={(user) => (
            <Card>
              <CardContent className="space-y-3">
                <div className="space-y-1">
                  <p className="font-medium text-foreground">{user.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {user.email ?? '—'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{ROLE_LABEL[user.role]}</Badge>
                  {user.isActive ? (
                    <Badge>Activo</Badge>
                  ) : (
                    <Badge variant="destructive">Desactivado</Badge>
                  )}
                  <span className="text-xs text-muted-foreground">
                    Último ingreso: {formatDateTime(user.lastLoginAt)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditError(null);
                      setEditingUser(user);
                    }}
                  >
                    <Pencil aria-hidden="true" />
                    Editar
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={update.isPending}
                    onClick={() => {
                      handleToggleActive(user);
                    }}
                  >
                    {user.isActive ? (
                      <>
                        <PowerOff aria-hidden="true" />
                        Desactivar
                      </>
                    ) : (
                      <>
                        <Power aria-hidden="true" />
                        Activar
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={send.isPending || !user.email}
                    onClick={() => {
                      setPageError(null);
                      setCredentialsTarget(user);
                    }}
                  >
                    <KeyRound aria-hidden="true" />
                    Mandar credenciales
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        />
      )}

      <CreateUserDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        isSubmitting={create.isPending}
        serverError={createError}
        onSubmit={handleCreate}
      />

      <EditUserDialog
        key={editingUser?.id ?? 'no-user'}
        user={editingUser}
        onOpenChange={(open) => {
          if (!open) setEditingUser(null);
        }}
        isSubmitting={update.isPending}
        serverError={editError}
        onSubmit={handleEdit}
      />

      <AlertDialog
        open={credentialsTarget !== null}
        onOpenChange={(open) => {
          if (!open) setCredentialsTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mandar credenciales nuevas</AlertDialogTitle>
            <AlertDialogDescription>
              Se genera una contraseña nueva para {credentialsTarget?.name} y se
              le manda por correo. La contraseña anterior deja de funcionar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleSendCredentials}>
              Mandar credenciales
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <CredentialsDialog
        credentials={shownCredentials}
        onOpenChange={(open) => {
          if (!open) setShownCredentials(null);
        }}
      />
    </section>
  );
}

/**
 * The dialog of the creation.
 *
 * The password can be written or left empty: empty means that the server
 * generates one. The button «Generar» fills the field with a proposal made
 * in the browser, which the owner can accept or change.
 */
function CreateUserDialog({
  open,
  onOpenChange,
  isSubmitting,
  serverError,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isSubmitting: boolean;
  serverError: string | null;
  onSubmit: (values: CreateUserValues) => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<StaffRole>('EMPLOYEE');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [password, setPassword] = useState('');
  const [sendEmail, setSendEmail] = useState(true);
  const [clientError, setClientError] = useState<string | null>(null);

  const reset = () => {
    setName('');
    setEmail('');
    setRole('EMPLOYEE');
    setPhone('');
    setAddress('');
    setPassword('');
    setSendEmail(true);
    setClientError(null);
  };

  // The dialog always opens empty: the account that was created does not
  // leave its data behind for the next one.
  useEffect(() => {
    if (open) reset();
  }, [open]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setClientError(null);
    if (name.trim().length < 2) {
      setClientError('El nombre debe tener al menos 2 caracteres');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setClientError('Escribe un correo válido');
      return;
    }
    if (password && password.length < PASSWORD_MIN_LENGTH) {
      setClientError(
        `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres`,
      );
      return;
    }
    onSubmit({ name, email, role, phone, address, password, sendEmail });
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
      title="Agregar usuario"
      description="Crea la cuenta de una persona del equipo con la contraseña que elijas o con una generada."
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={() => {
              reset();
              onOpenChange(false);
            }}
          >
            Cancelar
          </Button>
          <Button type="submit" form="create-user-form" disabled={isSubmitting}>
            {isSubmitting ? 'Creando…' : 'Crear usuario'}
          </Button>
        </div>
      }
    >
      <form id="create-user-form" onSubmit={handleSubmit} className="space-y-4">
        <Field>
          <FieldLabel htmlFor="user-name">Nombre</FieldLabel>
          <Input
            id="user-name"
            type="text"
            autoComplete="off"
            minLength={2}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="user-email">Correo</FieldLabel>
          <Input
            id="user-email"
            type="email"
            inputMode="email"
            autoComplete="off"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="user-role">Rol</FieldLabel>
          <Select
            value={role}
            onValueChange={(value) => setRole(value as StaffRole)}
          >
            <SelectTrigger id="user-role" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="EMPLOYEE">Empleado</SelectItem>
              <SelectItem value="OWNER">Dueño</SelectItem>
            </SelectContent>
          </Select>
        </Field>

        <Field>
          <FieldLabel htmlFor="user-phone">Teléfono (opcional)</FieldLabel>
          <Input
            id="user-phone"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="user-address">Dirección (opcional)</FieldLabel>
          <Input
            id="user-address"
            type="text"
            autoComplete="off"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="user-password">Contraseña (opcional)</FieldLabel>
          <div className="flex items-center gap-2">
            <Input
              id="user-password"
              type="text"
              autoComplete="new-password"
              minLength={PASSWORD_MIN_LENGTH}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setPassword(generatePassword());
              }}
            >
              Generar
            </Button>
          </div>
          <FieldDescription>
            Déjala vacía para que la contraseña la genere el servidor. Si la
            escribes, debe tener al menos {PASSWORD_MIN_LENGTH} caracteres.
          </FieldDescription>
        </Field>

        <div className="flex items-start gap-2">
          <input
            id="user-send-email"
            type="checkbox"
            className="mt-0.5 size-4 accent-primary"
            checked={sendEmail}
            onChange={(e) => setSendEmail(e.target.checked)}
          />
          <Label htmlFor="user-send-email" className="font-normal leading-snug">
            Enviar las credenciales por correo
          </Label>
        </div>

        {clientError && <Alert variant="destructive">{clientError}</Alert>}

        {serverError && <Alert variant="destructive">{serverError}</Alert>}

        {/* role=status rather than aria-live on the button: a live region has to
            pre-exist and announce its own content change, not the name of the
            control the user just activated. */}
        <span role="status" className="sr-only">
          {isSubmitting ? 'Creando…' : ''}
        </span>
      </form>
    </FormDialog>
  );
}

/**
 * The dialog of the edit.
 *
 * The email does not move: the account keeps the address it was created
 * with, and the credentials travel to that address.
 */
function EditUserDialog({
  user,
  onOpenChange,
  isSubmitting,
  serverError,
  onSubmit,
}: {
  user: UserView | null;
  onOpenChange: (open: boolean) => void;
  isSubmitting: boolean;
  serverError: string | null;
  onSubmit: (user: UserView, values: EditUserValues) => void;
}) {
  // The form is mounted with the account that is being edited, so it always
  // starts with its data.
  const [name, setName] = useState(user?.name ?? '');
  const [role, setRole] = useState<StaffRole>(user?.role ?? 'EMPLOYEE');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [address, setAddress] = useState(user?.address ?? '');
  const [clientError, setClientError] = useState<string | null>(null);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;
    setClientError(null);
    if (name.trim().length < 2) {
      setClientError('El nombre debe tener al menos 2 caracteres');
      return;
    }
    onSubmit(user, { name, role, phone, address });
  };

  return (
    <FormDialog
      open={user !== null}
      onOpenChange={onOpenChange}
      title="Editar usuario"
      description={user?.email ? `Cuenta de ${user.email}` : undefined}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={() => {
              onOpenChange(false);
            }}
          >
            Cancelar
          </Button>
          <Button type="submit" form="edit-user-form" disabled={isSubmitting}>
            {isSubmitting ? 'Guardando…' : 'Guardar cambios'}
          </Button>
        </div>
      }
    >
      <form id="edit-user-form" onSubmit={handleSubmit} className="space-y-4">
        <Field>
          <FieldLabel htmlFor="edit-user-name">Nombre</FieldLabel>
          <Input
            id="edit-user-name"
            type="text"
            autoComplete="off"
            minLength={2}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="edit-user-role">Rol</FieldLabel>
          <Select
            value={role}
            onValueChange={(value) => setRole(value as StaffRole)}
          >
            <SelectTrigger id="edit-user-role" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="EMPLOYEE">Empleado</SelectItem>
              <SelectItem value="OWNER">Dueño</SelectItem>
            </SelectContent>
          </Select>
        </Field>

        <Field>
          <FieldLabel htmlFor="edit-user-phone">Teléfono (opcional)</FieldLabel>
          <Input
            id="edit-user-phone"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="edit-user-address">Dirección (opcional)</FieldLabel>
          <Input
            id="edit-user-address"
            type="text"
            autoComplete="off"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </Field>

        {clientError && <Alert variant="destructive">{clientError}</Alert>}

        {serverError && <Alert variant="destructive">{serverError}</Alert>}

        {/* role=status rather than aria-live on the button: a live region has to
            pre-exist and announce its own content change, not the name of the
            control the user just activated. */}
        <span role="status" className="sr-only">
          {isSubmitting ? 'Guardando…' : ''}
        </span>
      </form>
    </FormDialog>
  );
}

/**
 * The screen of the credentials, right after they are created or sent.
 *
 * The password is shown here and nowhere else: the server keeps only its
 * hash, so this is the only moment it can be copied.
 */
function CredentialsDialog({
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
