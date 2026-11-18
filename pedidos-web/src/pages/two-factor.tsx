import { FormEvent, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { toDataURL } from 'qrcode';
import {
  useDisableTwoFactor,
  useEnableTwoFactor,
  useSetupTwoFactor,
  useTwoFactorStatus,
} from '../hooks/use-two-factor';
import { toApiError } from '../lib/auth';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';

export function TwoFactorPage() {
  const status = useTwoFactorStatus();
  const setup = useSetupTwoFactor();
  const enable = useEnableTwoFactor();
  const disable = useDisableTwoFactor();

  const [code, setCode] = useState('');
  const [enablePassword, setEnablePassword] = useState('');
  const [disablePassword, setDisablePassword] = useState('');
  // The message the server sends when the password does not match: it is
  // shown next to the form instead of only in a toast that disappears.
  const [enableError, setEnableError] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const enabled = status.data ?? false;
  const setupData = setup.data;

  // The QR is drawn in the browser: the `otpauth://` URI never leaves the
  // device and there is no image service on the server.
  useEffect(() => {
    const uri = setupData?.otpauthUri;
    if (!uri) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    void toDataURL(uri, { width: 240, margin: 1 })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [setupData?.otpauthUri]);

  const handleEnable = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setEnableError(null);
    enable.mutate(
      { code, password: enablePassword },
      {
        onSuccess: () => {
          // The secret is never shown again: the setup screen is left behind.
          setCode('');
          setEnablePassword('');
          setup.reset();
        },
        onError: (err) => {
          const apiErr = toApiError(err);
          setEnableError(
            apiErr.message || 'No pudimos activar la verificación en dos pasos',
          );
        },
      },
    );
  };

  const handleDisable = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    disable.mutate(disablePassword, {
      onSuccess: () => {
        setDisablePassword('');
      },
    });
  };

  return (
    <section className="space-y-6 max-w-2xl">
      <header className="space-y-1">
        {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
        <h1 className="font-heading text-2xl font-semibold">Verificación en dos pasos</h1>
        <p className="text-sm text-muted-foreground">
          Es opcional. Cuando está activa, al ingresar se te pide un código de
          tu app autenticadora además de la contraseña.
        </p>
      </header>

      {/* role=status rather than aria-live on the skeleton: a live region has to
          pre-exist and announce its own content change, not the decorative bars. */}
      <span role="status" className="sr-only">
        {status.isLoading ? 'Cargando el estado de la verificación' : ''}
      </span>

      {status.isLoading && (
        <div aria-hidden="true" className="space-y-3">
          <Card>
            <CardContent className="space-y-3">
              <Skeleton className="h-5 w-1/3" />
              <Skeleton className="h-4 w-2/3" />
            </CardContent>
          </Card>
        </div>
      )}

      {!status.isLoading && status.isError && (
        <Alert variant="destructive">
          <AlertTitle>No pudimos leer el estado de la verificación</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>Revisa tu conexión e inténtalo de nuevo.</p>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void status.refetch();
              }}
            >
              <RefreshCw aria-hidden="true" />
              Reintentar
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {!status.isLoading && !status.isError && enabled && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <h2 className="font-heading text-lg font-semibold">
                Está activada
              </h2>
              <Badge variant="secondary">Activa</Badge>
            </div>
            <CardDescription>
              Al ingresar vas a escribir el código de 6 dígitos que muestra tu
              app autenticadora.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleDisable} className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="disable-password">
                  Contraseña para desactivarla
                </Label>
                <Input
                  id="disable-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={disablePassword}
                  onChange={(e) => setDisablePassword(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Pedimos tu contraseña para que nadie que use tu sesión pueda
                  dejar la verificación de lado.
                </p>
              </div>

              <Button
                type="submit"
                variant="outline"
                disabled={disable.isPending || disablePassword.length === 0}
              >
                {disable.isPending ? 'Desactivando…' : 'Desactivar'}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {!status.isLoading && !status.isError && !enabled && !setupData && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <h2 className="font-heading text-lg font-semibold">
                Está desactivada
              </h2>
              <Badge variant="outline">Desactivada</Badge>
            </div>
            <CardDescription>
              Activa la verificación en dos pasos para que tu cuenta pida un
              código de tu app además de la contraseña.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              type="button"
              disabled={setup.isPending}
              onClick={() => {
                setup.mutate();
              }}
            >
              {setup.isPending ? 'Preparando…' : 'Activar la verificación'}
            </Button>
          </CardContent>
        </Card>
      )}

      {!status.isLoading && !status.isError && setupData && (
        <Card>
          <CardHeader>
            <h2 className="font-heading text-lg font-semibold">
              Vincula tu app autenticadora
            </h2>
            <CardDescription>
              Escanea el código con tu app. Si tu app no lee el código QR,
              escribe el secreto a mano.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="Código QR para vincular la app autenticadora"
                  className="h-60 w-60 rounded-lg border border-border bg-white p-2"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="flex h-60 w-60 items-center justify-center rounded-lg border border-border bg-muted text-xs text-muted-foreground"
                >
                  Preparando el código QR…
                </div>
              )}

              <div className="space-y-1">
                {/* Not a <Label>: the secret is text, not a form field, and a
                    label pointing to it would be an invalid association. */}
                <p className="text-sm font-medium">Secreto</p>
                {/* select-all: the person has to copy the secret to type it in
                    the app, and the text is long enough to be a hassle to
                    select by hand. */}
                <code
                  className="block select-all break-all rounded-lg bg-muted px-3 py-2 font-mono text-sm"
                >
                  {setupData.secret}
                </code>
                <p className="text-xs text-muted-foreground">
                  Este secreto se muestra una sola vez. Cópialo y guárdalo ahora:
                  después no vuelve a aparecer. Si lo pierdes, puedes empezar de
                  nuevo y se genera un secreto nuevo.
                </p>
              </div>
            </div>

            <form onSubmit={handleEnable} className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="two-factor-code">
                  Código de tu app
                </Label>
                <Input
                  id="two-factor-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]*"
                  maxLength={6}
                  placeholder="123456"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                />
                <p className="text-xs text-muted-foreground">
                  Ingresa el código de 6 dígitos que muestra tu app para
                  confirmar la vinculación.
                </p>
              </div>

              <div className="space-y-1">
                <Label htmlFor="two-factor-password">
                  Contraseña para activarla
                </Label>
                <Input
                  id="two-factor-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={enablePassword}
                  onChange={(e) => {
                    setEnablePassword(e.target.value);
                    // The old message is about the previous attempt: it does
                    // not apply to the password being typed now.
                    setEnableError(null);
                  }}
                />
                <p className="text-xs text-muted-foreground">
                  Confirma tu contraseña para activar la verificación en dos
                  pasos. La pedimos para que nadie que use tu sesión pueda
                  activar un segundo factor que solo esa persona pueda usar.
                </p>
              </div>

              {enableError && (
                <Alert variant="destructive">
                  <AlertDescription>{enableError}</AlertDescription>
                </Alert>
              )}

              <div className="flex flex-wrap gap-2">
                <Button
                  type="submit"
                  disabled={
                    enable.isPending ||
                    code.length !== 6 ||
                    enablePassword.length === 0
                  }
                >
                  {enable.isPending ? 'Activando…' : 'Activar'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={enable.isPending}
                  onClick={() => {
                    // The secret of a canceled setup is worthless: the person
                    // has to start again to get a new one.
                    setCode('');
                    setEnablePassword('');
                    setEnableError(null);
                    setup.reset();
                  }}
                >
                  Cancelar
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
