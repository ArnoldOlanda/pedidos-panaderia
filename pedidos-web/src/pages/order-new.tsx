import { FormEvent, useEffect, useRef, useState } from 'react';
import { ArrowLeft, RefreshCw, Send } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useProduct } from '../hooks/use-product';
import { usePlaceOrder } from '../hooks/use-place-order';
import { useResendVerification } from '../hooks/use-resend-verification';
import { toApiError } from '../lib/api';
import { getOrCreateDeviceId } from '../lib/device';
import { closesInLabel, formatCloseTimeLima, formatPrice } from '../lib/format';
import { useAuth } from '../store/auth';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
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
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import type { OrderDeliveryChannel, OrderPaymentMethod } from '../lib/orders';

const MAX_QUANTITY = 10;
const MAX_NAME_LENGTH = 120;
const MAX_ADDRESS_LENGTH = 200;
const MAX_NOTE_LENGTH = 300;

const ADDRESS_REQUIRED_MESSAGE =
  'La dirección es obligatoria para la entrega a domicilio';

interface BuyerInfo {
  name: string;
  phone: string;
  address: string;
  note: string;
}

function NewOrderSkeleton() {
  return (
    <Card aria-hidden="true">
      <CardContent className="space-y-3">
        <Skeleton className="h-7 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-32" />
      </CardContent>
    </Card>
  );
}

export function OrderNewPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const productId = searchParams.get('productId') ?? undefined;
  const { data, isLoading, isError, error, refetch } = useProduct(productId);
  const productError = isError ? toApiError(error) : null;
  const isNotFound = productError?.status === 404;

  const user = useAuth((s) => s.user);
  const status = useAuth((s) => s.status);
  const resend = useResendVerification();

  const [quantity, setQuantity] = useState(1);
  // The two axes of the order: where it is delivered and how it is paid.
  // They are independent: Yape is a way of paying, not a way of delivering.
  const [deliveryChannel, setDeliveryChannel] = useState<OrderDeliveryChannel>(
    'DELIVERY',
  );
  const [paymentMethod, setPaymentMethod] = useState<OrderPaymentMethod>(
    'CASH',
  );
  const [buyer, setBuyer] = useState<BuyerInfo>({
    name: '',
    phone: '',
    address: '',
    note: '',
  });
  const [orderError, setOrderError] = useState<{ status: number; message: string } | null>(null);

  // The account is a good starting point, but the buyer writes the data of
  // the order: the snapshot is what they send. The prefill only fills what
  // is empty, so it never overwrites what the buyer typed.
  const prefilled = useRef(false);
  useEffect(() => {
    if (prefilled.current) return;
    if (!user) return;
    prefilled.current = true;
    setBuyer((current) => ({
      name: current.name || user.name || '',
      phone: current.phone || user.phone || '',
      address: current.address || user.address || '',
      note: current.note,
    }));
  }, [user]);

  const placeOrder = usePlaceOrder();
  const pending = placeOrder.isPending;

  const productIsClosed = Boolean(data?.closed) || (data ? new Date(data.closesAt).getTime() <= Date.now() : false);

  // A buyer without a confirmed email cannot order: the server would
  // answer 403 anyway, so the form says it before the person tries.
  const emailNotVerified = user?.emailVerified === false;
  const signedIn = status === 'authenticated';

  // The address belongs to the delivery: a pickup in the store does not need
  // one, so it is only asked (and only required) with the delivery channel.
  const addressRequired = deliveryChannel === 'DELIVERY';
  const addressMissing = addressRequired && buyer.address.trim().length === 0;

  const buyerValid =
    buyer.name.trim().length > 0 &&
    buyer.phone.trim().length > 0 &&
    !addressMissing;

  const handleSubmit = (event?: FormEvent<HTMLFormElement>) => {
    if (event) event.preventDefault();
    if (!data) return;
    if (!signedIn) {
      setOrderError({ status: 401, message: 'Ingresa con tu cuenta para hacer un pedido' });
      return;
    }
    if (emailNotVerified) {
      setOrderError({
        status: 403,
        message: 'Confirma tu correo para poder pedir',
      });
      return;
    }
    if (!buyerValid) {
      setOrderError({
        status: 400,
        message: addressMissing
          ? ADDRESS_REQUIRED_MESSAGE
          : 'Completa los datos del comprador',
      });
      return;
    }
    setOrderError(null);
    const note = buyer.note.trim();
    const address = buyer.address.trim();
    placeOrder.mutate(
      {
        productId: data.id,
        quantity,
        name: buyer.name.trim(),
        phone: buyer.phone.trim(),
        // A pickup in the store goes without an address: the order is stored
        // with an empty one.
        ...(addressRequired && address ? { address } : {}),
        ...(note ? { note } : {}),
        buyerDeviceId: getOrCreateDeviceId(),
        deliveryChannel,
        paymentMethod,
      },
      {
        onSuccess: () => {
          setTimeout(() => navigate('/orders'), 1200);
        },
        onError: (err) => {
          const apiErr = toApiError(err);
          setOrderError(apiErr);
        },
      },
    );
  };

  return (
    <section className="space-y-4">
      <Link
        to="/catalog"
        className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-3.5" />
        Catálogo
      </Link>

      {isLoading && <NewOrderSkeleton />}

      {!isLoading && isNotFound && (
        <Card className="text-muted-foreground">
          <CardContent>
            <p>No encontramos este producto</p>
            <Link
              to="/catalog"
              className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              <ArrowLeft aria-hidden="true" className="size-3.5" />
              Volver al catálogo
            </Link>
          </CardContent>
        </Card>
      )}

      {!isLoading && isError && !isNotFound && (
        <Alert variant="destructive">
          <p>No pudimos cargar este producto</p>
          <Button
            type="button"
            className="mt-3"
            onClick={() => {
              void refetch();
            }}
          >
            <RefreshCw aria-hidden="true" />
            Reintentar
          </Button>
        </Alert>
      )}

      {!isLoading && !isError && data && productIsClosed && (
        <Card className="text-muted-foreground">
          <CardHeader>
            {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
            <h1 className="font-heading text-2xl font-semibold tracking-tight">{data.name}</h1>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm">Este producto ya no acepta pedidos.</p>
            <Link
              to="/catalog"
              className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              <ArrowLeft aria-hidden="true" className="size-3.5" />
              Volver al catálogo
            </Link>
          </CardContent>
        </Card>
      )}

      {!isLoading && !isError && data && !productIsClosed && (
        <form onSubmit={handleSubmit}>
          <Card>
            <CardHeader>
              {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
              <h1 className="font-heading text-2xl font-semibold tracking-tight">{data.name}</h1>
              <p className="text-sm text-muted-foreground">
                {formatPrice(data.price)} · Cierra a las {formatCloseTimeLima(data.closesAt)} ·{' '}
                {closesInLabel(data.closesAt, data.closed)}
              </p>
            </CardHeader>

            <CardContent className="space-y-4">
              {!signedIn && (
                <Alert>
                  <AlertTitle>Ingresa para hacer el pedido</AlertTitle>
                  <AlertDescription>
                    Los pedidos se guardan en tu cuenta, así que necesitas
                    iniciar sesión.{' '}
                    <Link to="/login" className="font-medium text-primary hover:underline">
                      Ingresar
                    </Link>
                  </AlertDescription>
                </Alert>
              )}

              {signedIn && emailNotVerified && (
                <Alert>
                  <AlertTitle>Confirma tu correo para poder pedir</AlertTitle>
                  <AlertDescription>
                    <span>
                      Todavía no confirmamos el correo de tu cuenta. Te enviamos
                      un enlace para confirmarlo.
                    </span>{' '}
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      disabled={resend.isPending}
                      onClick={() => {
                        resend.mutate();
                      }}
                    >
                      {resend.isPending
                        ? 'Enviando…'
                        : 'Reenviar el correo de confirmación'}
                    </Button>
                  </AlertDescription>
                </Alert>
              )}

              <fieldset className="space-y-3 border-t border-border pt-4">
                <legend className="text-sm font-medium">Datos del comprador</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="buyer-name">Nombre</Label>
                    <Input
                      id="buyer-name"
                      type="text"
                      autoComplete="name"
                      maxLength={MAX_NAME_LENGTH}
                      required
                      value={buyer.name}
                      onChange={(e) => setBuyer({ ...buyer, name: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="buyer-phone">Teléfono</Label>
                    <Input
                      id="buyer-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      maxLength={MAX_NAME_LENGTH}
                      required
                      value={buyer.phone}
                      onChange={(e) => setBuyer({ ...buyer, phone: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor="delivery-channel">Canal de entrega</Label>
                    <Select
                      value={deliveryChannel}
                      onValueChange={(value) =>
                        setDeliveryChannel(value as OrderDeliveryChannel)
                      }
                    >
                      <SelectTrigger id="delivery-channel" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="DELIVERY">
                          Entrega a domicilio
                        </SelectItem>
                        <SelectItem value="PICKUP">Recojo en tienda</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor="payment-method">Medio de pago</Label>
                    <Select
                      value={paymentMethod}
                      onValueChange={(value) =>
                        setPaymentMethod(value as OrderPaymentMethod)
                      }
                    >
                      <SelectTrigger id="payment-method" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="YAPE">Yape</SelectItem>
                        <SelectItem value="CASH">Efectivo</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      El negocio confirma el pago cuando lo verifica.
                    </p>
                  </div>
                  {addressRequired ? (
                    <div className="space-y-1 sm:col-span-2">
                      <Label htmlFor="buyer-address">Dirección</Label>
                      <Input
                        id="buyer-address"
                        type="text"
                        autoComplete="street-address"
                        maxLength={MAX_ADDRESS_LENGTH}
                        required
                        value={buyer.address}
                        onChange={(e) => setBuyer({ ...buyer, address: e.target.value })}
                      />
                      {addressMissing && (
                        <p className="text-xs text-destructive">
                          {ADDRESS_REQUIRED_MESSAGE}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground sm:col-span-2">
                      Recoges en tienda: no hace falta escribir una dirección.
                    </p>
                  )}
                </div>

                <Field>
                  <FieldLabel htmlFor="buyer-note">Nota (opcional)</FieldLabel>
                  <Textarea
                    id="buyer-note"
                    maxLength={MAX_NOTE_LENGTH}
                    placeholder="Por ejemplo: sin azúcar, recoger por la tarde"
                    value={buyer.note}
                    onChange={(e) => setBuyer({ ...buyer, note: e.target.value })}
                  />
                  <FieldDescription>
                    Lo que le digas al negocio sobre este pedido.
                  </FieldDescription>
                </Field>
              </fieldset>

              <Field className="w-32">
                <FieldLabel htmlFor="quantity">Cantidad</FieldLabel>
                <Input
                  id="quantity"
                  type="number"
                  min={1}
                  max={MAX_QUANTITY}
                  required
                  value={quantity}
                  onChange={(e) => {
                    const raw = Number.parseInt(e.target.value, 10);
                    if (Number.isNaN(raw)) {
                      setQuantity(1);
                      return;
                    }
                    setQuantity(Math.min(MAX_QUANTITY, Math.max(1, raw)));
                  }}
                />
                <FieldDescription>máx. {MAX_QUANTITY}</FieldDescription>
              </Field>

              <p className="text-sm">
                Total: <span className="font-semibold">{formatPrice(data.price * quantity)}</span>
              </p>

              {orderError && (
                <Alert variant="destructive">
                  <p>{orderError.message || 'No pudimos registrar el pedido'}</p>
                  <Button type="button" className="mt-3" onClick={() => handleSubmit()}>
                    <RefreshCw aria-hidden="true" />
                    Reintentar
                  </Button>
                </Alert>
              )}

              <Button
                type="submit"
                disabled={pending || !buyerValid || !signedIn || emailNotVerified}
              >
                <Send aria-hidden="true" />
                {pending ? 'Procesando…' : 'Confirmar pedido'}
              </Button>
            </CardContent>
          </Card>
        </form>
      )}

      {/* role=status rather than aria-live on the skeleton: a live region has to
          pre-exist and announce its own content change, not the decorative bars. */}
      <span role="status" className="sr-only">
        {isLoading ? 'Cargando producto' : ''}
      </span>
    </section>
  );
}
