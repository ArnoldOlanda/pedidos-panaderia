import { Pencil, Trash2, X } from 'lucide-react';
import type { CategoryView } from '@/lib/categories';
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

interface CategoryActionsProps {
  category: CategoryView;
  /** How many products of the panel are in this category. */
  productCount: number;
  onEdit: () => void;
  onDelete: () => void;
  isDeleting: boolean;
}

/**
 * Row/card actions of a category, shared by the desktop table and the mobile
 * card so the delete confirmation is not duplicated.
 *
 * Removing a category does not remove its products: they are left without a
 * category, and the confirmation says how many are.
 */
export function CategoryActions({
  category,
  productCount,
  onEdit,
  onDelete,
  isDeleting,
}: CategoryActionsProps) {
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
              {`¿Eliminar la categoría "${category.name}"?`}
            </AlertDialogTitle>
            {productCount > 0 && (
              <p className="text-sm text-muted-foreground">
                {`${productCount} ${
                  productCount === 1 ? 'producto' : 'productos'
                } quedarán sin categoría: no se borran.`}
              </p>
            )}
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
