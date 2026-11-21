import { FormEvent, useEffect, useRef, useState } from 'react';
import { ArrowLeft, RefreshCw, Send } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useCartLines } from '../hooks/use-cart';
import { usePlaceOrder } from '../hooks/use-place-order';
import { useResendVerification } from '../hooks/use-resend-verification';
import { getOrCreateDeviceId } from '../lib/device';
import { formatPrice } from '../lib/format';
import { orderErrorMessage } from '../lib/orders';
import { useAuth } from '../store/auth';
import { useCart } from '../store/cart';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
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

export function CheckoutPage() {
  const navigate = useNavigate();
  const { lines, total, isLoading, isError } = useCartLines();

  const user = useAuth((s) => s.user);
  const status = useAuth((s) => s.status);
  const resend = useResendVerification();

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
  const [orderError, setOrderError] = useState<string | null>(null);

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
  const clearCart = useCart((s) => s.clear);
  const pending = placeOrder.isPending;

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

  const cartIsEmpty = !isLoading && lines.length === 0;

  const handleSubmit = (event?: FormEvent<HTMLFormElement>) => {
    if (event) event.preventDefault();
    if (lines.length === 0) {
      setOrderError('El carrito está vacío');
      return;
    }
    if (!signedIn) {
      setOrderError('Ingresa con tu cuenta para hacer un pedido');
      return;
    }
    if (emailNotVerified) {
      setOrderError('Confirma tu correo para poder pedir');
      return;
    }
    if (!buyerValid) {
      setOrderError(
        addressMissing
          ? ADDRESS_REQUIRED_MESSAGE
          : 'Completa los datos del comprador',
      );
      return;
    }
    setOrderError(null);
    const note = buyer.note.trim();
    const address = buyer.address.trim();
    placeOrder.mutate(
      {
        // The whole cart, in one order: the price is not sent, the server
        // reads it from the catalog and keeps the snapshot.
        items: lines.map((line) => ({
          productId: line.productId,
          quantity: line.quantity,
        })),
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
          // The cart became the order: it is empty now.
          clearCart();
          navigate('/orders');
        },
        onError: (err) => {
          // The cart stays as it is: the order was not created, so the
          // buyer can fix what the server complained about and try again.
          setOrderError(
            orderErrorMessage(err, 'No pudimos registrar el pedido'),
          );
        },
      },
    );
  };

  return (
    <section className="space-y-6">
      <header className="space-y-2">
        <Link
          to="/cart"
          className="motion-link inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-3.5" />
          Volver al carrito
        </Link>
        {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Confirmar el pedido
        </h1>
        <p className="text-sm text-muted-foreground">
          Revisa lo que pediste, escribe cómo lo quieres y envíalo al negocio.
        </p>
      </header>

      {/* role=status rather than aria-live on the skeleton: a live region has to
          pre-exist and announce its own content change, not the decorative bars. */}
      <span role="status" className="sr-only">
        {isLoading ? 'Cargando carrito' : ''}
      </span>

      {isLoading && (
        <Card aria-hidden="true">
          <CardContent className="space-y-3">
            <Skeleton className="h-7 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      )}

      {!isLoading && isError && (
        <Alert variant="destructive">
          <AlertTitle>No pudimos cargar el catálogo</AlertTitle>
          <AlertDescription>
            <p>
              El carrito necesita los precios del catálogo, así que el pedido no
              se puede confirmar todavía.
            </p>
          </AlertDescription>
        </Alert>
      )}

      {!isLoading && !isError && cartIsEmpty && (
        <Card className="motion-card">
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              El carrito está vacío: no hay nada que pedir.
            </p>
            <Button asChild className="motion-button">
              <Link to="/catalog">Ver el catálogo</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {!isLoading && !isError && !cartIsEmpty && (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/*
            The guest cannot order: the order is stored in an account. The
            panel says it before the person fills anything, and gives the two
            ways out.
          */}
          {!signedIn && (
            <Card className="motion-card bg-muted/50">
              <CardContent className="space-y-4">
                <div className="space-y-1">
                  <h2 className="font-heading text-base font-semibold">
                    Ingresa para hacer el pedido
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Los pedidos se guardan en tu cuenta, así que necesitas
                    iniciar sesión o crear una cuenta antes de confirmar.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button asChild className="motion-button">
                    {/* The `next` brings the person back to this checkout
                        once the session is open. */}
                    <Link to="/login?next=/checkout">Ingresar</Link>
                  </Button>
                  <Button asChild variant="outline" className="motion-button">
                    <Link to="/register?next=/checkout">Crear una cuenta</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {signedIn && emailNotVerified && (
            <Alert>
              <AlertTitle>Confirma tu correo para poder pedir</AlertTitle>
              <AlertDescription className="space-y-2">
                <p>
                  Todavía no confirmamos el correo de tu cuenta. Te enviamos un
                  enlace para confirmarlo.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="motion-button"
                    disabled={resend.isPending}
                    onClick={() => {
                      resend.mutate();
                    }}
                  >
                    {resend.isPending
                      ? 'Enviando…'
                      : 'Reenviar el correo de confirmación'}
                  </Button>
                  <Button asChild variant="ghost" size="sm" className="motion-button">
                    <Link to="/sessions">Ver mis sesiones</Link>
                  </Button>
                </div>
              </AlertDescription>
            </Alert>
          )}

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
            <Card className="motion-card order-2 lg:order-1">
              <CardContent className="space-y-6">
                <fieldset className="space-y-4">
                  <legend className="font-heading text-base font-semibold">
                    Entrega y pago
                  </legend>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field>
                      <FieldLabel htmlFor="delivery-channel">
                        Canal de entrega
                      </FieldLabel>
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
                          <SelectItem value="PICKUP">
                            Recojo en tienda
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="payment-method">
                        Medio de pago
                      </FieldLabel>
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
                      <FieldDescription>
                        El negocio confirma el pago cuando lo verifica.
                      </FieldDescription>
                    </Field>
                  </div>
                </fieldset>

                <fieldset className="space-y-4 border-t border-border pt-6">
                  <legend className="font-heading text-base font-semibold">
                    Datos del comprador
                  </legend>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field>
                      <FieldLabel htmlFor="buyer-name">Nombre</FieldLabel>
                      <Input
                        id="buyer-name"
                        type="text"
                        autoComplete="name"
                        maxLength={MAX_NAME_LENGTH}
                        required
                        value={buyer.name}
                        onChange={(e) => setBuyer({ ...buyer, name: e.target.value })}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="buyer-phone">Teléfono</FieldLabel>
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
                    </Field>
                    {addressRequired ? (
                      <Field className="sm:col-span-2">
                        <FieldLabel htmlFor="buyer-address">Dirección</FieldLabel>
                        <Input
                          id="buyer-address"
                          type="text"
                          autoComplete="street-address"
                          maxLength={MAX_ADDRESS_LENGTH}
                          required
                          aria-invalid={addressMissing}
                          value={buyer.address}
                          onChange={(e) => setBuyer({ ...buyer, address: e.target.value })}
                        />
                        {addressMissing && (
                          <p className="text-xs text-destructive">
                            {ADDRESS_REQUIRED_MESSAGE}
                          </p>
                        )}
                      </Field>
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

                {orderError && (
                  <Alert variant="destructive">
                    <AlertDescription className="space-y-3">
                      <p>{orderError}</p>
                      <Button
                        type="button"
                        variant="outline"
                        className="motion-button"
                        onClick={() => handleSubmit()}
                      >
                        <RefreshCw aria-hidden="true" />
                        Reintentar el pedido
                      </Button>
                    </AlertDescription>
                  </Alert>
                )}

                <Button
                  type="submit"
                  className="motion-button"
                  disabled={pending || !buyerValid || !signedIn || emailNotVerified}
                >
                  <Send aria-hidden="true" />
                  {pending ? 'Enviando el pedido…' : 'Confirmar el pedido'}
                </Button>
              </CardContent>
            </Card>

            <Card className="motion-card order-1 lg:order-2 lg:sticky lg:top-6">
              <CardContent className="space-y-4">
                <h2 className="font-heading text-base font-semibold">
                  Tu pedido
                </h2>
                <ul className="space-y-2">
                  {lines.map((line) => (
                    <li
                      key={line.productId}
                      className="flex items-start justify-between gap-3 text-sm"
                    >
                      <span>
                        {line.product?.name ?? 'Producto no disponible'} ×{' '}
                        {line.quantity}
                        {!line.available && line.unavailableReason && (
                          <span className="block text-xs text-destructive">
                            {line.unavailableReason}
                          </span>
                        )}
                      </span>
                      <span className="font-medium">
                        {line.subtotal === null ? '—' : formatPrice(line.subtotal)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="space-y-1 border-t border-border pt-3">
                  <p className="text-sm text-muted-foreground">Total</p>
                  <p className="font-heading text-2xl font-semibold">
                    {formatPrice(total)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    El precio final lo calcula el negocio al confirmar el pedido.
                  </p>
                </div>
                {lines.some((line) => !line.available) && (
                  <p className="text-sm text-destructive">
                    Hay productos que ya no se pueden pedir. Quítalos del carrito
                    antes de confirmar.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        </form>
      )}
    </section>
  );
}
