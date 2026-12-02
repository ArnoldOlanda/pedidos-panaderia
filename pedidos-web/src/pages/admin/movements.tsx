import { Link } from 'react-router-dom';
import { useAuth } from '../../store/auth';
import { usePermissions } from '../../hooks/use-permissions';
import { useInventory } from '../../hooks/use-inventory';
import { MovementsList } from '@/components/inventory/movements-list';
import { Card, CardContent } from '@/components/ui/card';

/**
 * The ledger of the stock, on its own screen.
 *
 * Everything that entered or left the store lives here: purchases,
 * production, waste and the adjustments of the physical counts. The
 * inventory screen keeps what is left of each ingredient.
 */
export function AdminMovementsPage() {
  const user = useAuth((s) => s.user);
  const { canManageCatalog } = usePermissions();
  // The ingredients feed the filter by insumo of the ledger.
  const inventoryQuery = useInventory();
  const items = inventoryQuery.data?.items ?? [];

  // Same rule as the inventory: the buyer stays out, and the screen says so.
  if (user && !canManageCatalog) {
    return (
      <Card className="text-muted-foreground">
        <CardContent className="space-y-3">
          {/* A real h1, not CardTitle: CardTitle renders a div, which would leave the page without a heading element. */}
          <h1 className="font-heading text-2xl font-semibold text-foreground">
            Movimientos
          </h1>
          <p className="text-sm">
            Esta sección es solo para el equipo del negocio.
          </p>
          <Link
            to="/catalog"
            className="inline-block text-sm font-medium text-primary hover:underline"
          >
            Volver al catálogo →
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <section className="space-y-6">
      <header className="space-y-1">
        <h1 className="font-heading text-2xl font-semibold">Movimientos</h1>
        <p className="text-sm text-muted-foreground">
          Historial de todo lo que entró y salió del almacén
        </p>
      </header>

      <MovementsList items={items} />
    </section>
  );
}
