import { format } from 'date-fns';

/**
 * A date of the calendar, as the panel and the catalog show it: 22/11/2026.
 *
 * The backend speaks ISO, and the screen speaks days: the expiration of a
 * batch is a day for the person who reads it, not an instant.
 */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return format(date, 'dd/MM/yyyy');
}

/**
 * How many units are left, as the catalog says it: "12 unidades".
 */
export function formatUnits(units: number): string {
  return `${units} ${units === 1 ? 'unidad' : 'unidades'}`;
}

// Soles are rounded to tenths because the smallest coin in use is S/ 0.10, and
// shown with the trailing zero so they read as cents (S/ 12.50, S/ 0.70). The
// amounts are only rounded for display; the backend keeps the exact values.
export function formatPrice(price: number): string {
  const tenths = Math.sign(price) * Math.round(Math.abs(price) * 10) / 10;
  return new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(tenths);
}

// Cost per usage unit is often far below one sol (S/ 0.004 per gram on a 4.00/kg
// insumo), and formatPrice rounds to tenths, so it would render as S/ 0.00
// and hide the arithmetic the recipe form is trying to show. Only per-usage-unit
// costs use this formatter; every money total uses formatPrice. Allow up to 4
// decimals while keeping the currency style and the trailing cents of normal
// prices.
export function formatPrecisePrice(price: number): string {
  return new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(price);
}

/**
 * The money of the axis of a chart, without the decimals: "S/ 1.2k".
 *
 * The axis needs short numbers that do not repeat: below ten soles the
 * decimal is what tells two bars apart.
 */
export function formatAxisPrice(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return 'S/ 0';
  if (value >= 1000) return `S/ ${Math.round(value / 1000)}k`;
  if (value >= 10) return `S/ ${Math.round(value)}`;
  return `S/ ${value.toFixed(1)}`;
}

// A recipe response may omit the labor column an older backend does not return.
// Rendering must survive that (there is no error boundary around this route), so
// a non-finite value shows the neutral placeholder instead of throwing on
// value.toFixed(2). Never fabricate a default percentage here.
export function formatPercent(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return `${value.toFixed(2)}%`;
}
