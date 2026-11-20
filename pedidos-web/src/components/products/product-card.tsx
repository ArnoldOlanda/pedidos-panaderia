import { Package, Pencil } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatDate, formatPercent, formatPrice, formatUnits } from '@/lib/format';
import { PRODUCT_STATUS_BADGE, PRODUCT_STATUS_LABEL, productStatus } from '@/lib/product-status';
import type { PanelProduct } from '@/lib/products';
import { ProductStockActions } from './product-stock-actions';
import { ProductVisibilityActions } from './product-visibility-actions';

interface ProductCardProps {
  product: PanelProduct;
  onEdit: () => void;
  onProduction: () => void;
}

/**
 * The mobile card of a product of the panel.
 *
 * It carries the numbers of the recipe (cost, price, profit and margin), the
 * stock of the product and the moves the product can make in the catalog.
 */
export function ProductCard({ product, onEdit, onProduction }: ProductCardProps) {
  const status = productStatus(product.visibility);
  return (
    <article>
      <Card>
        <CardContent className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              {/* A real h3, not CardTitle: CardTitle renders a div, which would leave the card without a heading element. h3 nests it under the section's h2 heading. */}
              <h3 className="font-heading text-lg font-semibold">{product.name}</h3>
              <p className="text-sm text-muted-foreground">
                Receta: {product.recipeName || '—'}
              </p>
              {product.createdByName && (
                <p className="text-sm text-muted-foreground">
                  Agregado al catálogo por {product.createdByName}
                </p>
              )}
            </div>
            <div className="text-right space-y-1">
              <p className="text-primary font-medium">{formatPrice(product.price)}</p>
              <Badge {...PRODUCT_STATUS_BADGE[status]}>{PRODUCT_STATUS_LABEL[status]}</Badge>
            </div>
          </div>

          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Costo</dt>
            <dd>{formatPrice(product.cost)}</dd>
            <dt className="text-muted-foreground">Ganancia</dt>
            <dd>{formatPrice(product.profit)}</dd>
            <dt className="text-muted-foreground">Margen</dt>
            <dd>{formatPercent(product.margin)}</dd>
            {/* The stock is only counted for the products that have the control
                on: the others are sold as before, without stock. */}
            <dt className="text-muted-foreground">Stock</dt>
            <dd>
              {product.stockTracked
                ? formatUnits(product.available ?? 0)
                : 'Sin control de stock'}
            </dd>
            <dt className="text-muted-foreground">Caduca</dt>
            <dd>{formatDate(product.nextExpiry)}</dd>
          </dl>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onProduction}>
              <Package aria-hidden="true" />
              Producción
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={onEdit}>
              <Pencil aria-hidden="true" />
              Editar ficha
            </Button>
            <ProductStockActions product={product} />
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <ProductVisibilityActions product={product} />
          </div>
        </CardContent>
      </Card>
    </article>
  );
}
