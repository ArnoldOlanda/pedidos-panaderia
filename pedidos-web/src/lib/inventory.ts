import { api } from './api';

export type IngredientUnit = 'G' | 'KG' | 'ML' | 'L' | 'UNIT';

/**
 * One ingredient, as the inventory shows it.
 *
 * The stock and the minimum speak in usage units (grams, milliliters,
 * units): that is the unit the recipes use and the one the stock is counted
 * in. The prices speak in purchase units: that is what the business pays.
 */
export interface InventoryItem {
  id: string;
  name: string;
  usageUnit: IngredientUnit;
  purchaseUnit: IngredientUnit;
  /** How many usage units fit in one purchase unit (1000: 1 kg is 1000 g). */
  conversionFactor: number;
  /** What one purchase unit costs (the last price paid). */
  purchasePrice: number;
  /** The stock that is left, in usage units. */
  stock: number;
  /** The stock that is left, in purchase units. */
  stockInPurchaseUnits: number;
  /** The minimum of the owner, in usage units. Zero when it was never set. */
  minStock: number;
  /** The minimum the backend suggests, in usage units. */
  suggestedMinStock: number;
  /** Whether the stock is below the minimum. */
  isBelowMinimum: boolean;
  /** The money of the stock of this ingredient, at the last price paid. */
  unitValue: number;
  /** The money of the stock of this ingredient, at the fifo prices. */
  fifoValue: number;
  /** When the ingredient was bought the last time. */
  lastPurchasedAt: string | null;
  /** What one purchase unit cost the last time it was bought. */
  lastPurchasePrice: number | null;
}

/**
 * What the business has to buy, and how much.
 *
 * The quantity is in purchase units: that is how the business buys and
 * pays.
 */
export interface PurchaseSuggestionLine {
  ingredientId: string;
  ingredientName: string;
  purchaseUnit: IngredientUnit;
  /** How much to buy, in purchase units. */
  quantity: number;
  /** What one purchase unit costs (the last price paid). */
  unitPrice: number;
  /** The stock of today, in usage units. */
  currentStock: number;
  /** The minimum of the owner, in usage units. */
  minStock: number;
}

/** The inventory of the whole business. */
export interface InventoryView {
  items: InventoryItem[];
  /** The money of the stock, at the last price paid. */
  totalValue: number;
  /** The money of the stock, at the fifo prices: what it really cost. */
  totalFifoValue: number;
  /** How many ingredients are below their minimum. */
  lowStockCount: number;
  /** What to buy. */
  purchaseSuggestion: PurchaseSuggestionLine[];
}

/**
 * The inventory of the business.
 *
 * The team reads it: knowing what is left of each ingredient is part of the
 * daily work.
 */
export async function getInventory(): Promise<InventoryView> {
  const { data } = await api.get<InventoryView>('/inventory');
  return data;
}

/**
 * Sets the minimum of an ingredient.
 *
 * It is the owner's number: the backend suggests one, but this is the one
 * that counts. Only the owner can write it.
 */
export async function setMinStock(
  id: string,
  minStock: number,
): Promise<InventoryItem> {
  const { data } = await api.patch<InventoryItem>(
    `/inventory/ingredients/${id}`,
    { minStock },
  );
  return data;
}

/** The kind of movement the ledger can show. */
export type MovementType =
  | 'PURCHASE'
  | 'CONSUMPTION'
  | 'WASTE'
  | 'ADJUSTMENT';

/** How the panel names each kind of movement. */
export const MOVEMENT_TYPE_LABEL: Record<MovementType, string> = {
  PURCHASE: 'Compra',
  CONSUMPTION: 'Producción',
  WASTE: 'Merma',
  ADJUSTMENT: 'Conteo',
};

/** One line of the ledger of movements. */
export interface Movement {
  id: string;
  type: MovementType;
  ingredientId: string;
  ingredientName: string;
  /** With its sign: it enters the store or it leaves it, in usage units. */
  quantity: number;
  /** What one usage unit of it cost. */
  unitCost: number;
  /** The money of the movement. */
  totalCost: number;
  /** When it happened (ISO). */
  occurredAt: string;
  /** What it was, in words. */
  description: string;
}

/** The filters of the ledger. */
export interface MovementFilters {
  type?: MovementType;
  ingredientId?: string;
  from?: string;
  to?: string;
}

/** The waste of an ingredient. */
export interface Waste {
  id: string;
  ingredientId: string;
  ingredientName: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  reason: string;
  notes: string | null;
  createdById: string;
  createdAt: string;
}

/** What the registration of a waste needs. */
export interface CreateWasteInput {
  ingredientId: string;
  /** How much was thrown away, in usage units. */
  quantity: number;
  /** Why it was thrown away. */
  reason: string;
  notes?: string;
}

/** One line of a count: what was counted and what the system said. */
export interface CountLine {
  id: string;
  ingredientId: string;
  ingredientName: string;
  countedQuantity: number;
  systemQuantity: number;
  difference: number;
  unitCost: number;
  totalCost: number;
}

/** A physical count of the store. */
export interface Count {
  id: string;
  countedAt: string;
  notes: string | null;
  createdById: string;
  createdAt: string;
  lines: CountLine[];
  /** What the count moved, all together. */
  totalDifference: number;
}

/**
 * The ledger of the movements of the stock.
 *
 * The most recent movement comes first.
 */
export async function listMovements(
  filters?: MovementFilters,
): Promise<Movement[]> {
  const { data } = await api.get<Movement[]>('/inventory/movements', {
    params: filters,
  });
  return data;
}

/** Registers the waste of an ingredient. */
export async function createWaste(input: CreateWasteInput): Promise<Waste> {
  const { data } = await api.post<Waste>('/inventory/waste', input);
  return data;
}

/** The counts of the store, the most recent first. */
export async function listCounts(): Promise<Count[]> {
  const { data } = await api.get<Count[]>('/inventory/counts');
  return data;
}

/** Registers a physical count of the store. */
export async function createCount(input: {
  countedAt?: string;
  notes?: string;
  lines: { ingredientId: string; countedQuantity: number }[];
}): Promise<Count> {
  const { data } = await api.post<Count>('/inventory/counts', input);
  return data;
}
