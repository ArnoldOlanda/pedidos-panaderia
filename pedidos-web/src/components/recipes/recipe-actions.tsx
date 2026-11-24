import { Pencil, Trash2, X } from 'lucide-react';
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
import type { Recipe } from '@/lib/recipes';

interface RecipeActionsProps {
  recipe: Recipe;
  onEdit: () => void;
  onDelete: () => void;
  isDeleting: boolean;
}

/**
 * Row/card actions for a single recipe, shared by the desktop table and the
 * mobile card so the delete confirmation dialog is not duplicated. The
 * repeated row actions render as icon-only buttons (Pencil, Trash2) with the
 * description in a tooltip; the AlertDialog keeps icon + text for the
 * destructive confirmation.
 */
export function RecipeActions({
  recipe,
  onEdit,
  onDelete,
  isDeleting,
}: RecipeActionsProps) {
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
              {`¿Eliminar la receta "${recipe.name}"?`}
            </AlertDialogTitle>
          </AlertDialogHeader>
          {/* Cancelar and Eliminar are the visible controls that replace
              the browser's own confirm chrome; the title keeps the exact
              question the native dialog used to ask. The leading icon (X /
              Trash2) is decorative; the verb is the accessible name. */}
          <AlertDialogFooter>
            <AlertDialogCancel>
              <X aria-hidden="true" />
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={onDelete}
            >
              <Trash2 aria-hidden="true" />
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
