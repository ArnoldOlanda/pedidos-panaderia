import { format, subDays } from 'date-fns';
import type { InventoryItem, Movement } from './inventory';

/**
 * The numbers of the panel of the business.
 *
 * They are read from the movements and from the inventory, and they are
 * calculated here, in the browser: the panel does not ask the API for a
 * report it could draw by itself.
 *
 * Two rules run through this file:
 *
 * 1. The money is counted in **soles**. Quantities are not added together:
 *    grams and milliliters are not the same thing, and a kilogram of flour
 *    is not a kilogram of sugar. Money, on the other hand, is the same for
 *    every insumo.
 * 2. The direction of a movement comes from its **sign**: what enters is
 *    positive, what leaves is negative.
 */

/** One day of the daily flow: what entered and what left, in money. */
export interface DailyFlowPoint {
  /** The day, as `yyyy-MM-dd`. */
  day: string;
  /** The day, as the panel shows it: `24/11`. */
  label: string;
  /** The money that entered the store that day. */
  incoming: number;
  /** The money that left the store that day. */
  outgoing: number;
}

/** One bar of a horizontal chart: an ingredient and the number on it. */
export interface IngredientAmount {
  id: string;
  name: string;
  /** The number of the bar: money, in soles. */
  value: number;
}

/** The day of a movement, in the calendar of the person reading it. */
function dayKey(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return format(date, 'yyyy-MM-dd');
}

/**
 * The money of a movement, always positive.
 *
 * The consumption and the waste leave the store, but their `totalCost` is
 * the money that was spent, not a negative number. What the chart needs is
 * how much money moved, not its sign.
 */
function movementAmount(movement: Movement): number {
  return Math.abs(movement.totalCost);
}

/**
 * The flow of the store, day by day: what entered and what left.
 *
 * The window always carries every one of its days, even the ones without
 * movements: a day without movement is a bar of zero, and not a hole in the
 * chart.
 *
 * @param movements The movements of the window.
 * @param days How many days back the chart reaches (today included).
 * @param today The day the chart ends on.
 */
export function aggregateDailyFlow(
  movements: Movement[],
  days: number,
  today: Date = new Date(),
): DailyFlowPoint[] {
  const window: DailyFlowPoint[] = [];
  const byDay = new Map<string, DailyFlowPoint>();

  for (let back = days - 1; back >= 0; back -= 1) {
    const date = subDays(today, back);
    const day = format(date, 'yyyy-MM-dd');
    const point: DailyFlowPoint = {
      day,
      label: format(date, 'dd/MM'),
      incoming: 0,
      outgoing: 0,
    };
    window.push(point);
    byDay.set(day, point);
  }

  for (const movement of movements) {
    const key = dayKey(movement.occurredAt);
    if (!key) continue;
    const point = byDay.get(key);
    if (!point) continue;
    const amount = movementAmount(movement);
    if (movement.quantity >= 0) {
      point.incoming += amount;
    } else {
      point.outgoing += amount;
    }
  }

  return window;
}

/**
 * The money of the stock of each ingredient, biggest first.
 *
 * It is the value at the last price paid: what the business would pay today
 * to replace everything it has stored.
 *
 * @param items The inventory of the business.
 * @param limit How many ingredients the chart shows.
 */
export function aggregateStockValue(
  items: InventoryItem[],
  limit = 8,
): IngredientAmount[] {
  return items
    .map((item) => ({
      id: item.id,
      name: item.name,
      value: item.unitValue,
    }))
    .filter((row) => row.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
}

/**
 * The money lost by waste, per ingredient, biggest first.
 *
 * It only counts the movements of type `WASTE`: what went out by production
 * is not a loss.
 *
 * @param movements The movements of the window.
 * @param limit How many ingredients the chart shows.
 */
export function aggregateWaste(
  movements: Movement[],
  limit = 8,
): IngredientAmount[] {
  const byIngredient = new Map<string, IngredientAmount>();

  for (const movement of movements) {
    if (movement.type !== 'WASTE') continue;
    const row = byIngredient.get(movement.ingredientId) ?? {
      id: movement.ingredientId,
      name: movement.ingredientName,
      value: 0,
    };
    row.value += movementAmount(movement);
    byIngredient.set(movement.ingredientId, row);
  }

  return [...byIngredient.values()]
    .filter((row) => row.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
}

/**
 * The day the chart of the last month starts on, as the API reads it:
 * `yyyy-MM-dd`.
 */
export function daysAgoIso(days: number, today: Date = new Date()): string {
  return format(subDays(today, days), 'yyyy-MM-dd');
}
