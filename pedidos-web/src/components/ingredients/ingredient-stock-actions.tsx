import { Boxes, PackageCheck } from 'lucide-react';
import { useUpdateIngredientStock } from '@/hooks/use-ingredients';
import type { Ingredient } from '@/lib/ingredients';
import { Button } from '@/components/ui/button';
import { ActionButton } from '@/components/records/action-button';

interface IngredientStockActionsProps {
  ingredient: Ingredient;
  /**
   * In the table of the panel the action is an icon with a tooltip; in the
   * mobile card it keeps its label, because there is no hover on a phone.
   */
  iconOnly?: boolean;
}

/**
 * Turns the stock control of an ingredient on or off.
 *
 * With the control on, the stock of the ingredient is what was bought minus
 * what was used, and producing takes from it; with it off, the ingredient
 * keeps being used as before: its price counts, its stock does not.
 */
export function IngredientStockActions({
  ingredient,
  iconOnly = false,
}: IngredientStockActionsProps) {
  const updateStock = useUpdateIngredientStock();
  const isThisPending =
    updateStock.isPending && updateStock.variables?.id === ingredient.id;

  const label = ingredient.stockTracked
    ? 'Quitar control de stock'
    : 'Controlar stock';
  const Icon = ingredient.stockTracked ? PackageCheck : Boxes;
  const toggle = () =>
    updateStock.mutate({
      id: ingredient.id,
      stockTracked: !ingredient.stockTracked,
    });

  if (iconOnly) {
    return (
      <ActionButton
        label={label}
        icon={Icon}
        disabled={isThisPending}
        onClick={toggle}
      />
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={isThisPending}
      onClick={toggle}
    >
      <Icon aria-hidden="true" />
      {label}
    </Button>
  );
}
