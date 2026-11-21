import { Link } from 'react-router-dom';
import { useCatalogProducts } from '@/hooks/use-catalog-products';
import { formatPrice } from '@/lib/format';
import { STARTER_PHOTOS } from '@/lib/photos';
import { Button } from '@/components/ui/button';
import { ProductGrid, ProductGridSkeleton } from '@/components/public/product-grid';

/**
 * The home of the shop.
 *
 * It says what the bakery sells, for whom, and one hard fact: how many
 * products of the catalog are available now, and from what price. The
 * photographs are the ones of the bakery at work; the catalog is one click
 * away.
 */
export function HomePage() {
  const { data, isLoading } = useCatalogProducts();
  const available = (data ?? []).filter((product) => !product.soldOut);
  const cheapest = available.reduce<number | null>(
    (min, product) => (min === null || product.price < min ? product.price : min),
    null,
  );

  const fact = isLoading
    ? 'Cargando el catálogo'
    : available.length === 0
      ? 'No hay productos disponibles ahora'
      : `${available.length} ${available.length === 1 ? 'producto disponible' : 'productos disponibles'} ahora, desde ${formatPrice(cheapest ?? 0)}`;

  const heroPhoto = STARTER_PHOTOS[0];

  return (
    <div className="flex flex-col gap-12">
      {/* The hero fills the first screen on its own: the next section starts
          below the fold, so no other heading peeks into it. */}
      <section className="grid items-center gap-8 md:min-h-[calc(100vh-4rem)] md:grid-cols-2">
        <div className="flex flex-col items-start gap-4">
          <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
            Pastelería por encargo para tu mesa
          </h1>
          <p className="text-sm font-medium text-foreground">{fact}</p>
          <p className="max-w-prose text-muted-foreground">
            Elige del catálogo y arma tu pedido: cada producto muestra su
            precio, sus unidades disponibles y su fecha de vencimiento.
          </p>
          <Button asChild size="lg" className="motion-button">
            <Link to="/catalog">Ver el catálogo</Link>
          </Button>
        </div>

        <div className="overflow-hidden rounded-lg border border-border bg-muted">
          <div className="aspect-[4/3] w-full">
            <img
              src={heroPhoto.url}
              alt={heroPhoto.alt}
              className="h-full w-full object-cover"
              width={1200}
              height={900}
              fetchPriority="high"
            />
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-heading text-xl font-semibold tracking-tight">
          Productos disponibles ahora
        </h2>
        {isLoading ? (
          <ProductGridSkeleton count={3} />
        ) : (
          <ProductGrid products={available.slice(0, 3)} />
        )}
        {/* The main action keeps its wording: the link to the catalog says
            the same thing the hero says, and it is a link here, not a second
            button competing with it. */}
        <Link
          to="/catalog"
          className="motion-link w-fit text-sm font-medium text-primary underline underline-offset-4"
        >
          Ver el catálogo
        </Link>
      </section>
    </div>
  );
}
