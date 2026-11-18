export function formatPrice(price: number): string {
  return new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN',
    minimumFractionDigits: 2,
  }).format(price);
}

// Cost per usage unit is often far below one sol (S/ 0.004 per gram on a 4.00/kg
// insumo), and formatPrice caps at 2 decimals, so it would render as S/ 0.00 and
// hide the arithmetic the recipe form is trying to show. A line subtotal
// (cantidad × precio) can fall below one cent the same way, so both the
// per-usage-unit price and the row subtotal use this formatter. Allow up to 4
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

// A recipe response may omit the labor column an older backend does not return.
// Rendering must survive that (there is no error boundary around this route), so
// a non-finite value shows the neutral placeholder instead of throwing on
// value.toFixed(2). Never fabricate a default percentage here.
export function formatPercent(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return `${value.toFixed(2)}%`;
}
