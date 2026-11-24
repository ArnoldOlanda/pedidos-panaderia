import { api } from './api';

/**
 * The state of a batch, as the backend computes it.
 *
 * `DISPONIBLE` is a batch that still has units to sell, `AGOTADO` is one whose
 * units are all reserved or delivered, and `VENCIDO` is one whose expiration
 * has already passed.
 */
export type BatchState = 'DISPONIBLE' | 'AGOTADO' | 'VENCIDO';

/**
 * A batch of production, as the panel of the business sees it.
 *
 * The availability is not computed here: the backend is the single source of
 * truth for what is left to sell.
 */
export interface Batch {
  id: string;
  productId: string;
  productName: string;
  /** How many units were made. */
  quantity: number;
  /** When the units were made (ISO). */
  producedAt: string;
  /** When the units expire (ISO). */
  expiresAt: string;
  /** Units taken by orders that were not delivered yet. */
  reserved: number;
  /** Units of orders already delivered. */
  delivered: number;
  /** Units that were written off (they expired or they fell). */
  wasted: number;
  /** Units that can still be sold. */
  available: number;
  state: BatchState;
  createdAt: string;
}

/**
 * The registration of a batch.
 *
 * The dates are optional: when the expiration is not there, the backend takes
 * it from the useful life of the recipe of the product.
 */
export interface CreateBatchInput {
  productId: string;
  quantity: number;
  producedAt?: string;
  expiresAt?: string;
}

/** How the panel names each state of a batch. */
export const BATCH_STATE_LABEL: Record<BatchState, string> = {
  DISPONIBLE: 'Disponible',
  AGOTADO: 'Agotado',
  VENCIDO: 'Vencido',
};

/**
 * The batches of the business, the one that expires first on top.
 *
 * The product is optional: without it the list has every batch of the
 * business.
 */
export async function listBatches(productId?: string): Promise<Batch[]> {
  const { data } = await api.get<Batch[]>('/production/batches', {
    params: productId ? { productId } : undefined,
  });
  return data;
}

/** Registers a batch of production. */
export async function createBatch(input: CreateBatchInput): Promise<Batch> {
  const { data } = await api.post<Batch>('/production/batches', input);
  return data;
}

/**
 * Removes a batch that was loaded wrong.
 *
 * The backend refuses it (409) when the batch has reservations: those units
 * are already promised to an order.
 */
export async function deleteBatch(id: string): Promise<void> {
  await api.delete(`/production/batches/${id}`);
}

/** The production of a batch that was written off. */
export interface BatchWaste {
  id: string;
  batchId: string;
  productName: string;
  /** How many units were written off. */
  quantity: number;
  reason: string;
  notes: string | null;
  /** What those units really cost (the fifo cost of their ingredients). */
  realCost: number;
  createdById: string;
  createdAt: string;
}

/**
 * What the registration of a write-off needs.
 */
export interface CreateBatchWasteInput {
  /** How many units are written off. */
  quantity: number;
  /** Why they were thrown away. */
  reason: string;
  notes?: string;
}

/** One line of the report of the real cost. */
export interface CostReportRow {
  productId: string;
  productName: string;
  /** How many batches were made. */
  batches: number;
  /** How many units were made. */
  producedUnits: number;
  /** How many units were sold. */
  soldUnits: number;
  /** How many units were written off. */
  wastedUnits: number;
  /** How many units are still to sell. */
  availableUnits: number;
  /** The fifo cost of everything that was made. */
  realCost: number;
  /** What one unit really cost. */
  realCostPerUnit: number;
  /** The fifo cost of what was sold. */
  costOfSoldUnits: number;
  /** The money of what was sold (the price the buyer saw). */
  revenue: number;
  /** The fifo cost of what was thrown away. */
  wasteCost: number;
  /** What really stayed: revenue − costOfSoldUnits − wasteCost. */
  realMargin: number;
}

/**
 * Writes off units of a batch: they cannot be sold anymore.
 */
export async function writeOffBatch(
  id: string,
  input: CreateBatchWasteInput,
): Promise<BatchWaste> {
  const { data } = await api.post<BatchWaste>(
    `/production/batches/${id}/waste`,
    input,
  );
  return data;
}

/**
 * What the production really cost.
 *
 * The cost is the fifo one: what was really paid for what was made, and not
 * what the ingredient costs today.
 */
export async function getCostReport(): Promise<CostReportRow[]> {
  const { data } = await api.get<CostReportRow[]>('/production/costs');
  return data;
}
