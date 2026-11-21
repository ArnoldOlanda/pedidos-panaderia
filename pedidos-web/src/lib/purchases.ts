import { api } from './api';

/**
 * A line of a purchase: what was bought, of which ingredient and how much it
 * cost.
 *
 * The line speaks in the two units of the ingredient: `quantity`/`unitPrice`
 * are the usage units (what the stock and the recipes count) and
 * `purchaseQuantity`/`purchaseUnitPrice` are the purchase units (what the
 * business bought and paid). `lineTotal` is the money of the line.
 */
export interface PurchaseLineView {
  id: string;
  ingredientId: string;
  ingredientName: string;
  /** How much was bought, in usage units. */
  quantity: number;
  /** What one usage unit cost. */
  unitPrice: number;
  /** How much was bought, in the purchase unit. */
  purchaseQuantity: number;
  /** What one purchase unit cost. */
  purchaseUnitPrice: number;
  /** The money of the line: the purchase quantity times the purchase price. */
  lineTotal: number;
}

/**
 * A purchase as the panel shows it: a document with a date, a supplier, N
 * lines of ingredients and a total.
 *
 * The dates arrive as ISO strings.
 */
export interface PurchaseOrderView {
  id: string;
  purchasedAt: string;
  supplierId: string | null;
  supplierName: string | null;
  notes: string | null;
  lines: PurchaseLineView[];
  /** The money of the purchase: the sum of its lines. */
  total: number;
  createdById: string;
  createdByName: string;
  createdAt: string;
}

/**
 * A supplier of the catalogue.
 *
 * The counters come from the server: how many purchases it has and how much
 * was spent in it.
 */
export interface SupplierView {
  id: string;
  name: string;
  phone: string | null;
  notes: string | null;
  purchasesCount: number;
  lastPurchaseAt: string | null;
  totalSpent: number;
  createdAt: string;
}

/** A line of the form that registers a purchase. */
export interface PurchaseLineInput {
  ingredientId: string;
  /** How much was bought, in the purchase unit of the ingredient. */
  quantity: number;
  /** What one purchase unit cost. */
  unitPrice: number;
}

/** What the registration of a purchase needs. */
export interface CreatePurchaseInput {
  /** When it was bought (ISO). It is now, when the client does not say. */
  purchasedAt?: string;
  /** The supplier of the catalogue, when the purchase has one. */
  supplierId?: string;
  /** The name of a supplier that is not (yet) in the catalogue. */
  supplierName?: string;
  /** A note about the purchase. */
  notes?: string;
  lines: PurchaseLineInput[];
}

/** What the creation of a supplier needs. */
export interface CreateSupplierInput {
  name: string;
  phone?: string;
  notes?: string;
}

/**
 * The change of a supplier.
 *
 * The three fields are optional: a request that carries none of them has
 * nothing to change.
 */
export interface UpdateSupplierInput {
  name?: string;
  /** `null` takes the phone away. */
  phone?: string | null;
  /** `null` takes the notes away. */
  notes?: string | null;
}

/** The filters of the list of purchases. */
export interface PurchaseFilters {
  /** From this day (ISO), inclusive. */
  from?: string;
  /** Until this day (ISO), inclusive. */
  to?: string;
  /** Only the purchases of this supplier. */
  supplierId?: string;
}

/**
 * The purchases of the business, from the most recent to the oldest.
 */
export async function listPurchases(
  filters?: PurchaseFilters,
): Promise<PurchaseOrderView[]> {
  const params: Record<string, string> = {};
  if (filters?.from) params.from = filters.from;
  if (filters?.to) params.to = filters.to;
  if (filters?.supplierId) params.supplierId = filters.supplierId;
  const { data } = await api.get<PurchaseOrderView[]>('/purchases', { params });
  return data;
}

/** One purchase, with its lines. */
export async function getPurchase(id: string): Promise<PurchaseOrderView> {
  const { data } = await api.get<PurchaseOrderView>(`/purchases/${id}`);
  return data;
}

/**
 * Registers a purchase.
 *
 * The quantity and the price of every line are in the purchase unit of its
 * ingredient ("3 kg at S/ 6.50 the kg"): the backend converts them to usage
 * units, writes the new price of the ingredients and reprices the recipes and
 * their products.
 */
export async function createPurchase(
  input: CreatePurchaseInput,
): Promise<PurchaseOrderView> {
  const { data } = await api.post<PurchaseOrderView>('/purchases', input);
  return data;
}

/** The catalogue of the suppliers. */
export async function listSuppliers(): Promise<SupplierView[]> {
  const { data } = await api.get<SupplierView[]>('/suppliers');
  return data;
}

/** Adds a supplier to the catalogue. */
export async function createSupplier(
  input: CreateSupplierInput,
): Promise<SupplierView> {
  const { data } = await api.post<SupplierView>('/suppliers', input);
  return data;
}

/** Changes a supplier of the catalogue. */
export async function updateSupplier(
  id: string,
  input: UpdateSupplierInput,
): Promise<SupplierView> {
  const { data } = await api.patch<SupplierView>(`/suppliers/${id}`, input);
  return data;
}

/**
 * Removes a supplier of the catalogue.
 *
 * A supplier that has purchases is not removed: the server answers 409 and
 * the history of what was bought stays whole.
 */
export async function deleteSupplier(id: string): Promise<void> {
  await api.delete(`/suppliers/${id}`);
}
