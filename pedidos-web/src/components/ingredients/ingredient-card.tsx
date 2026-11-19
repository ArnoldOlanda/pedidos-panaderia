import {
  conversionLabel,
  INGREDIENT_UNIT_LABELS,
  stockLabel,
} from '@/lib/ingredients';
import type { Ingredient } from '@/lib/ingredients';
import { Receipt } from 'lucide-react';
import { formatPrice } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { IngredientStockActions } from './ingredient-stock-actions';
import { IngredientActions } from './ingredient-actions';

interface IngredientCardProps {
  ingredient: Ingredient;
  onEdit: () => void;
  onDelete: () => void;
  onShowPurchases: () => void;
  isDeleting: boolean;
}

/**
 * Mobile representation of a single ingredient. Mirrors the card idiom used by
 * the other vendor screens (root `article`, then `Card`, then `CardContent`).
 */
export function IngredientCard({
  ingredient,
  onEdit,
  onDelete,
  onShowPurchases,
  isDeleting,
}: IngredientCardProps) {
  return (
    <article>
      <Card>
        <CardContent className="space-y-3">
          {/* A real h3, not CardTitle: CardTitle renders a div, which would leave the card without a heading element. h3 nests it under the section's h2 heading. */}
          <h3 className="font-heading text-lg font-semibold">
            {ingredient.name}
          </h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Último precio pagado</dt>
            <dd>
              {`${formatPrice(ingredient.purchasePrice)} / ${INGREDIENT_UNIT_LABELS[ingredient.purchaseUnit]}`}
            </dd>
            <dt className="text-muted-foreground">Conversión</dt>
            <dd>{conversionLabel(ingredient)}</dd>
            <dt className="text-muted-foreground">Uso</dt>
            <dd>{INGREDIENT_UNIT_LABELS[ingredient.usageUnit]}</dd>
            {/* The dash says "the stock is not counted", not "there is none". */}
            <dt className="text-muted-foreground">Stock</dt>
            <dd>{stockLabel(ingredient)}</dd>
          </dl>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onShowPurchases}>
              <Receipt aria-hidden="true" />
              Compras
            </Button>
            <IngredientStockActions ingredient={ingredient} />
          </div>
          <IngredientActions
            ingredient={ingredient}
            onEdit={onEdit}
            onDelete={onDelete}
            isDeleting={isDeleting}
          />
        </CardContent>
      </Card>
    </article>
  );
}
