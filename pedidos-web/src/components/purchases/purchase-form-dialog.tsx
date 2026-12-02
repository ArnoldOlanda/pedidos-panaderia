import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, X } from 'lucide-react';
import { useIngredients } from '@/hooks/use-ingredients';
import {
  supplierKeys,
  useCreateSupplier,
  useSuppliers,
} from '@/hooks/use-purchases';
import { toApiError } from '@/lib/api';
import { formatPrice } from '@/lib/format';
import { INGREDIENT_UNIT_LABELS } from '@/lib/ingredients';
import type { CreatePurchaseInput, SupplierView } from '@/lib/purchases';
import { ActionButton } from '@/components/records/action-button';
import { FormDialog } from '@/components/records/form-dialog';
import {
  SupplierFormDialog,
  type SupplierFormValues,
} from '@/components/suppliers/supplier-form-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateField } from '@/components/ui/date-field';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

/** A line the form opens with: the inventory proposes them. */
export interface InitialPurchaseLine {
  ingredientId: string;
  /** How much, in the purchase unit of the ingredient. */
  quantity: string;
  /** What one purchase unit costs. */
  unitPrice: string;
}

interface PurchaseFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isSubmitting: boolean;
  /** A message of the client: the form itself found the problem. */
  validationError?: string | null;
  /** A message of the server: the purchase could not be registered. */
  serverError?: string | null;
  /**
   * The lines the form opens with.
   *
   * The inventory proposes what is missing; without them the form opens
   * empty, with a single empty line.
   */
  initialLines?: InitialPurchaseLine[];
  onSubmit: (input: CreatePurchaseInput) => void;
}

/** One line of the form, as it is being written. */
interface LineState {
  /** A key of the row: the ingredient can change, the row stays. */
  key: string;
  ingredientId: string;
  quantity: string;
  unitPrice: string;
}

/** Radix does not accept an empty string as the value of an item. */
const EMPTY = '__none__';

/**
 * The dialog that registers a purchase: a date, an optional supplier, N lines
 * of ingredients and the total at the foot.
 *
 * The quantity and the price of a line are in the **purchase unit** of its
 * ingredient ("3 kg at S/ 6.50 the kg"), because that is how the business
 * thinks. The backend converts them to usage units and reprices the recipes
 * and the products.
 */
export function PurchaseFormDialog({
  open,
  onOpenChange,
  isSubmitting,
  validationError,
  serverError,
  initialLines,
  onSubmit,
}: PurchaseFormDialogProps) {
  const formId = useId();
  const nextKey = useRef(1);

  const ingredientsQuery = useIngredients();
  const suppliersQuery = useSuppliers();
  const createSupplier = useCreateSupplier();
  const queryClient = useQueryClient();
  const ingredients = ingredientsQuery.data ?? [];
  const suppliers = suppliersQuery.data ?? [];

  const [purchasedAt, setPurchasedAt] = useState('');
  const [supplierChoice, setSupplierChoice] = useState<string>(EMPTY);
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<LineState[]>([]);
  const [clientError, setClientError] = useState<string | null>(null);
  /** The high of a provider that happens inside the form of the purchase. */
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddError, setQuickAddError] = useState<string | null>(null);
  /** The provider that was just created and still has to be selected. */
  const [pendingSupplierId, setPendingSupplierId] = useState<string | null>(
    null,
  );

  const newLine = (): LineState => ({
    key: `line-${nextKey.current++}`,
    ingredientId: '',
    quantity: '',
    unitPrice: '',
  });

  // Every open starts from the proposed lines (or from an empty form): the
  // purchase that was registered does not leave its data behind for the next
  // one.
  useEffect(() => {
    if (!open) return;
    setPurchasedAt(todayInputValue());
    setSupplierChoice(EMPTY);
    setNotes('');
    setLines(
      initialLines && initialLines.length > 0
        ? initialLines.map((line) => ({
            key: `line-${nextKey.current++}`,
            ingredientId: line.ingredientId,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
          }))
        : [newLine()],
    );
    setClientError(null);
  }, [open, initialLines]);

  const ingredientById = useMemo(
    () => new Map(ingredients.map((ingredient) => [ingredient.id, ingredient])),
    [ingredients],
  );

  const purchaseUnitLabel = (ingredientId: string): string => {
    const ingredient = ingredientById.get(ingredientId);
    if (!ingredient) return '';
    return INGREDIENT_UNIT_LABELS[ingredient.purchaseUnit];
  };

  const lineSubtotal = (line: LineState): number => {
    const quantity = Number(line.quantity);
    const unitPrice = Number(line.unitPrice);
    if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice)) return 0;
    return quantity * unitPrice;
  };

  const total = lines.reduce((sum, line) => sum + lineSubtotal(line), 0);

  const updateLine = (key: string, patch: Partial<LineState>) => {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );
  };

  const removeLine = (key: string) => {
    setLines((current) => {
      const remaining = current.filter((line) => line.key !== key);
      // The last line is never removed: there is always one line to write.
      return remaining.length > 0 ? remaining : current;
    });
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setClientError(null);

    if (lines.length === 0) {
      setClientError('Agrega al menos una línea de insumo');
      return;
    }

    const seen = new Set<string>();
    for (const line of lines) {
      if (!line.ingredientId) {
        setClientError('Elige un insumo en cada línea');
        return;
      }
      if (seen.has(line.ingredientId)) {
        setClientError('No repitas el mismo insumo en la misma compra');
        return;
      }
      seen.add(line.ingredientId);
      const quantity = Number(line.quantity);
      if (!Number.isFinite(quantity) || quantity <= 0) {
        setClientError('La cantidad debe ser un número mayor que 0');
        return;
      }
      const unitPrice = Number(line.unitPrice);
      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        setClientError('El precio debe ser un número igual o mayor que 0');
        return;
      }
    }

    onSubmit({
      ...(purchasedAt ? { purchasedAt: toIsoStartOfDay(purchasedAt) } : {}),
      ...(supplierChoice !== EMPTY ? { supplierId: supplierChoice } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      lines: lines.map((line) => ({
        ingredientId: line.ingredientId,
        quantity: Number(line.quantity),
        unitPrice: Number(line.unitPrice),
      })),
    });
  };

  /**
   * Selects the provider that was just created.
   *
   * The selection waits for the provider to be in the list. Radix keeps the
   * selected value in a hidden native select: setting a value whose option
   * was not rendered yet leaves that select empty, and the empty value comes
   * back as a change, so the visible select would end up showing nothing.
   */
  useEffect(() => {
    if (!pendingSupplierId) return;
    const isInTheList = suppliers.some(
      (supplier) => supplier.id === pendingSupplierId,
    );
    if (!isInTheList) return;
    setSupplierChoice(pendingSupplierId);
    setPendingSupplierId(null);
  }, [suppliers, pendingSupplierId]);

  /**
   * Creates a provider from inside the form of the purchase and selects it.
   *
   * The list of the select comes from the cache, so the provider that was
   * just created is inserted there: Radix does not show a value that is not
   * in the list, and without this the select would stay empty until the
   * query is refetched.
   */
  const handleCreateSupplier = (values: SupplierFormValues) => {
    setQuickAddError(null);
    createSupplier.mutate(
      {
        name: values.name,
        ...(values.phone ? { phone: values.phone } : {}),
        ...(values.notes ? { notes: values.notes } : {}),
      },
      {
        onSuccess: (supplier) => {
          queryClient.setQueryData<SupplierView[]>(
            supplierKeys.all,
            (current) => {
              const list = current ?? [];
              if (list.some((item) => item.id === supplier.id)) return list;
              return [supplier, ...list];
            },
          );
          setPendingSupplierId(supplier.id);
          setQuickAddOpen(false);
        },
        onError: (err) => {
          const apiErr = toApiError(err);
          setQuickAddError(
            apiErr.message && apiErr.message.trim()
              ? apiErr.message
              : 'No pudimos crear el proveedor',
          );
        },
      },
    );
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Registrar compra"
      description="Una compra es una visita al proveedor: la fecha, sus insumos y lo que costó todo."
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
          >
            <X aria-hidden="true" />
            Cerrar
          </Button>
          <Button type="submit" form={formId} disabled={isSubmitting}>
            <Plus aria-hidden="true" />
            {isSubmitting ? 'Registrando…' : 'Registrar compra'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="purchase-date">Fecha de compra</Label>
            <DateField
              id="purchase-date"
              value={purchasedAt}
              onValueChange={setPurchasedAt}
              clearable
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="purchase-supplier">Proveedor (opcional)</Label>
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <Select
                  value={supplierChoice}
                  onValueChange={setSupplierChoice}
                >
                  <SelectTrigger id="purchase-supplier" className="w-full">
                    <SelectValue placeholder="Sin proveedor" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={EMPTY}>Sin proveedor</SelectItem>
                    {suppliers.map((supplier) => (
                      <SelectItem key={supplier.id} value={supplier.id}>
                        {supplier.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {/* The high of a provider without leaving the purchase: the
                  same dialog of the CRUD opens on top of this one. */}
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Agregar proveedor"
                onClick={() => {
                  setQuickAddError(null);
                  setQuickAddOpen(true);
                }}
              >
                <Plus aria-hidden="true" />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              El botón + agrega un proveedor nuevo y lo deja seleccionado.
            </p>
          </div>
        </div>

        <div className="space-y-1">
          <Label htmlFor="purchase-notes">Notas (opcional)</Label>
          <Textarea
            id="purchase-notes"
            maxLength={500}
            placeholder="Pedido de la semana"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </div>

        <section className="space-y-3">
          {/* A real h2: the title of the dialog is the heading of the
              purchase, this one is the heading of its lines. */}
          <h2 className="font-heading text-lg font-semibold">Insumos</h2>

          {ingredientsQuery.isError && (
            <Alert variant="destructive">
              <AlertTitle>No pudimos cargar los insumos</AlertTitle>
              <AlertDescription>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    void ingredientsQuery.refetch();
                  }}
                >
                  Reintentar
                </Button>
              </AlertDescription>
            </Alert>
          )}

          <div className="space-y-3">
            {lines.map((line, index) => {
              const unit = purchaseUnitLabel(line.ingredientId);
              return (
                <div
                  key={line.key}
                  className="space-y-3 rounded-lg border border-border p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium">{`Línea ${index + 1}`}</p>
                    <ActionButton
                      label="Quitar línea"
                      icon={Trash2}
                      variant="outline"
                      onClick={() => removeLine(line.key)}
                      disabled={lines.length === 1}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor={`${line.key}-ingredient`}>Insumo</Label>
                      <Select
                        value={line.ingredientId || EMPTY}
                        onValueChange={(value) =>
                          updateLine(line.key, {
                            ingredientId: value === EMPTY ? '' : value,
                          })
                        }
                      >
                        <SelectTrigger
                          id={`${line.key}-ingredient`}
                          className="w-full"
                        >
                          <SelectValue placeholder="Elige un insumo" />
                        </SelectTrigger>
                        <SelectContent>
                          {ingredients.map((ingredient) => (
                            <SelectItem
                              key={ingredient.id}
                              value={ingredient.id}
                            >
                              {ingredient.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor={`${line.key}-quantity`}>
                        {unit ? `Cantidad (${unit})` : 'Cantidad'}
                      </Label>
                      <Input
                        id={`${line.key}-quantity`}
                        type="number"
                        step="0.001"
                        min="0.001"
                        inputMode="decimal"
                        placeholder="3"
                        value={line.quantity}
                        onChange={(event) =>
                          updateLine(line.key, { quantity: event.target.value })
                        }
                      />
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor={`${line.key}-unit-price`}>
                        {unit ? `Precio por ${unit}` : 'Precio'}
                      </Label>
                      <Input
                        id={`${line.key}-unit-price`}
                        type="number"
                        step="0.1"
                        min="0"
                        inputMode="decimal"
                        placeholder="6.50"
                        value={line.unitPrice}
                        onChange={(event) =>
                          updateLine(line.key, { unitPrice: event.target.value })
                        }
                      />
                    </div>

                    <div className="space-y-1">
                      <Label>Subtotal</Label>
                      <p className="flex h-8 items-center text-sm">
                        {formatPrice(lineSubtotal(line))}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setLines((current) => [...current, newLine()])}
          >
            <Plus aria-hidden="true" />
            Agregar línea
          </Button>
        </section>

        <div className="flex items-center justify-between border-t border-border pt-4">
          <p className="font-medium">Total</p>
          <p className="font-heading text-xl font-semibold">
            {formatPrice(total)}
          </p>
        </div>

        {clientError && (
          <p className="text-sm text-destructive" role="alert">
            {clientError}
          </p>
        )}

        {validationError && (
          <p className="text-sm text-destructive" role="alert">
            {validationError}
          </p>
        )}

        {serverError && (
          <p className="text-sm text-destructive" role="alert">
            {serverError}
          </p>
        )}
      </form>

      <SupplierFormDialog
        mode="create"
        open={quickAddOpen}
        onOpenChange={(open) => {
          if (!open) setQuickAddOpen(false);
        }}
        isSubmitting={createSupplier.isPending}
        serverError={quickAddError}
        onSubmit={handleCreateSupplier}
      />
    </FormDialog>
  );
}

/**
 * Today, as the date input wants it: the day of the calendar of the browser.
 */
function todayInputValue(): string {
  const now = new Date();
  const month = `${now.getMonth() + 1}`.padStart(2, '0');
  const day = `${now.getDate()}`.padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * A day of the calendar as an ISO instant.
 *
 * The date is taken at the local midnight, so the day that the person wrote
 * is the day that everybody reads back, whatever the timezone of the browser
 * is.
 */
function toIsoStartOfDay(day: string): string {
  return new Date(`${day}T00:00:00`).toISOString();
}
