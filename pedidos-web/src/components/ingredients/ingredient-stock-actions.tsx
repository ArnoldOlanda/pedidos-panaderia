import { Boxes, PackageCheck } from 'lucide-react';
import { useUpdateIngredientStock } from '@/hooks/use-update-ingredient-stock';
import type { Ingredient } from '@/lib/ingredients';
import { Button } from '@/components/ui/button';

interface IngredientStockActionsProps {
  ingredient: Ingredient;
}

/**
 * Turns the stock control of an ingredient on or off.
 *
 * With the control on, the stock of the ingredient is what was bought minus
 * what was used, and producing takes from it; with it off, the ingredient
 * keeps being used as before: its price counts, its stock does not.
 */
export function IngredientStockActions({ ingredient }: IngredientStockActionsProps) {
  const updateStock = useUpdateIngredientStock();
  const isThisPending =
    updateStock.isPending && updateStock.variables?.id === ingredient.id;

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={isThisPending}
      onClick={() =>
        updateStock.mutate({
          id: ingredient.id,
          stockTracked: !ingredient.stockTracked,
        })
      }
    >
      {ingredient.stockTracked ? (
        <PackageCheck aria-hidden="true" />
      ) : (
        <Boxes aria-hidden="true" />
      )}
      {ingredient.stockTracked ? 'Quitar control de stock' : 'Controlar stock'}
    </Button>
  );
}
