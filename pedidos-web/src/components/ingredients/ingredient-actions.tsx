import { Pencil, Trash2, X } from 'lucide-react';
import type { Ingredient } from '@/lib/ingredients';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { ActionButton } from '@/components/records/action-button';

interface IngredientActionsProps {
  ingredient: Ingredient;
  onEdit: () => void;
  onDelete: () => void;
  isDeleting: boolean;
}

/**
 * Row/card actions for a single ingredient, shared by the desktop table and the
 * mobile card so the delete confirmation dialog is not duplicated. The
 * repeated row actions render as icon-only buttons (Pencil, Trash2) with the
 * description in a tooltip; the AlertDialog keeps icon + text for the
 * destructive confirmation.
 */
export function IngredientActions({
  ingredient,
  onEdit,
  onDelete,
  isDeleting,
}: IngredientActionsProps) {
  return (
    <div className="flex gap-2 justify-end">
      <ActionButton label="Editar" icon={Pencil} onClick={onEdit} />
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <ActionButton
            label="Eliminar"
            icon={Trash2}
            variant="destructive"
            disabled={isDeleting}
          />
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {`¿Eliminar el insumo "${ingredient.name}"?`}
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              <X aria-hidden="true" />
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={onDelete}>
              <Trash2 aria-hidden="true" />
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
