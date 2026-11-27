import { Pencil, Trash2, X } from 'lucide-react';
import type { SupplierView } from '@/lib/purchases';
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

interface SupplierActionsProps {
  supplier: SupplierView;
  onEdit: () => void;
  onDelete: () => void;
  isDeleting: boolean;
}

/**
 * Row/card actions of a supplier, shared by the desktop table and the mobile
 * card so the delete confirmation is not duplicated.
 *
 * A supplier that has purchases is not removed: the history of what was
 * bought stays whole. The delete is not offered in that case, and the button
 * says why.
 */
export function SupplierActions({
  supplier,
  onEdit,
  onDelete,
  isDeleting,
}: SupplierActionsProps) {
  const hasPurchases = supplier.purchasesCount > 0;

  return (
    <div className="flex gap-2 justify-end">
      <ActionButton label="Editar" icon={Pencil} onClick={onEdit} />
      {hasPurchases ? (
        <ActionButton
          label="Tiene compras registradas: no se puede eliminar"
          icon={Trash2}
          variant="destructive"
          disabled
        />
      ) : (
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
                {`¿Eliminar el proveedor "${supplier.name}"?`}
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
      )}
    </div>
  );
}
