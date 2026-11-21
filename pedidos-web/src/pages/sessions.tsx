import { RefreshCw } from 'lucide-react';
import { useSessions } from '../hooks/use-sessions';
import { useRevokeSession } from '../hooks/use-revoke-session';
import { useLogoutAll } from '../hooks/use-logout';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

const DATE_FORMAT = new Intl.DateTimeFormat('es-PE', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function formatDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return DATE_FORMAT.format(date);
}

/**
 * A readable hint about the device, taken from the user agent the browser
 * sent. It is only a hint: the full user agent stays visible below it.
 */
function deviceLabel(userAgent: string | null): string {
  if (!userAgent) return 'Dispositivo desconocido';
  if (/Android/i.test(userAgent)) return 'Android';
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'iPhone o iPad';
  if (/Windows/i.test(userAgent)) return 'Windows';
  if (/Mac OS X|Macintosh/i.test(userAgent)) return 'Mac';
  if (/Linux/i.test(userAgent)) return 'Linux';
  return 'Otro dispositivo';
}

export function SessionsPage() {
  const sessions = useSessions();
  const revoke = useRevokeSession();
  const logoutAll = useLogoutAll();

  const list = sessions.data ?? [];

  const handleRevoke = (id: string) => {
    revoke.mutate({ id });
  };

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            Mis sesiones
          </h1>
          <p className="text-sm text-muted-foreground">
            Revoca las sesiones que no reconozcas: la persona que las usa ya no
            podrá ingresar.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="motion-button"
          disabled={logoutAll.isPending}
          onClick={() => {
            logoutAll.mutate();
          }}
        >
          Cerrar todas las sesiones
        </Button>
      </header>

      {/* role=status rather than aria-live on the skeleton: a live region has to
          pre-exist and announce its own content change, not the decorative bars. */}
      <span role="status" className="sr-only">
        {sessions.isLoading ? 'Cargando sesiones' : ''}
      </span>

      {sessions.isLoading && (
        <div aria-hidden="true" className="space-y-3">
          <Card className="motion-card">
            <CardContent className="space-y-3">
              <Skeleton className="h-5 w-1/3" />
              <Skeleton className="h-4 w-1/2" />
            </CardContent>
          </Card>
        </div>
      )}

      {!sessions.isLoading && sessions.isError && (
        <Alert variant="destructive">
          <AlertTitle>No pudimos cargar tus sesiones</AlertTitle>
          <AlertDescription>
            <Button
              type="button"
              variant="outline"
              className="motion-button"
              onClick={() => {
                void sessions.refetch();
              }}
            >
              <RefreshCw aria-hidden="true" />
              Reintentar la carga
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {!sessions.isLoading && !sessions.isError && list.length === 0 && (
        <Card className="motion-card text-muted-foreground">
          <CardContent>
            <p>No hay sesiones activas.</p>
          </CardContent>
        </Card>
      )}

      {!sessions.isLoading && !sessions.isError && list.length > 0 && (
        <div className="space-y-3">
          {list.map((session) => (
            <Card key={session.id} className="motion-card">
              <CardContent className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="font-heading text-lg font-semibold">
                      {deviceLabel(session.userAgent)}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      IP {session.ip ?? '—'} · Ingresó el{' '}
                      {formatDate(session.createdAt)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Última actividad: {formatDate(session.lastUsedAt)} · Vence
                      el {formatDate(session.expiresAt)}
                    </p>
                    {session.userAgent && (
                      <p className="break-all text-xs text-muted-foreground">
                        {session.userAgent}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    {session.current ? (
                      <Badge>Esta sesión</Badge>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        className="motion-button"
                        disabled={revoke.isPending}
                        onClick={() => {
                          handleRevoke(session.id);
                        }}
                      >
                        Revocar la sesión
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
