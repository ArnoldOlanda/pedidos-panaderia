import { Eye, EyeOff, PackageX } from 'lucide-react';
import { useUpdateProductVisibility } from '@/hooks/use-update-product-visibility';
import type { PanelProduct, ProductVisibility } from '@/lib/products';
import { Button } from '@/components/ui/button';

interface ProductVisibilityActionsProps {
  product: PanelProduct;
}

/**
 * The three moves a product can make in the catalog: offered, out of the
 * menu, or exhausted. The action that matches the current state is disabled,
 * so the panel always shows the three of them and never a state that is not
 * there.
 */
const VISIBILITY_ACTIONS: {
  visibility: ProductVisibility;
  label: string;
  icon: typeof Eye;
}[] = [
  { visibility: 'VISIBLE', label: 'Mostrar', icon: Eye },
  { visibility: 'HIDDEN', label: 'Ocultar', icon: EyeOff },
  { visibility: 'SOLD_OUT', label: 'Marcar agotado', icon: PackageX },
];

export function ProductVisibilityActions({ product }: ProductVisibilityActionsProps) {
  const updateVisibility = useUpdateProductVisibility();
  const isThisPending =
    updateVisibility.isPending && updateVisibility.variables?.id === product.id;

  return (
    <div className="flex flex-wrap justify-end gap-2">
      {VISIBILITY_ACTIONS.map((action) => {
        const Icon = action.icon;
        return (
          <Button
            key={action.visibility}
            type="button"
            variant="outline"
            size="sm"
            disabled={isThisPending || product.visibility === action.visibility}
            onClick={() =>
              updateVisibility.mutate({
                id: product.id,
                visibility: action.visibility,
              })
            }
          >
            <Icon aria-hidden="true" />
            {action.label}
          </Button>
        );
      })}
    </div>
  );
}
