import { formatPrice } from '@/lib/format';
import type { IngredientAmount } from '@/lib/dashboard';

interface AmountBarsProps {
  /** The rows of the chart, biggest first. */
  items: IngredientAmount[];
  /** What the bars measure. */
  title: string;
  /** What to say when there is nothing to show. */
  emptyMessage: string;
  /** The color of the bars: neutral for a value, red for a loss. */
  tone?: 'neutral' | 'destructive';
}

/**
 * A list of bars, one per ingredient.
 *
 * It is the shape that reads best on a phone and on a narrow screen: the
 * name, the bar and the number, one row after the other.
 */
export function AmountBars({
  items,
  title,
  emptyMessage,
  tone = 'neutral',
}: AmountBarsProps) {
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyMessage}</p>;
  }

  const max = Math.max(...items.map((item) => item.value), 1);
  const barColor =
    tone === 'destructive'
      ? 'bg-destructive'
      : 'bg-primary';

  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li
          key={item.id}
          className="grid grid-cols-[minmax(0,7rem)_1fr_auto] items-center gap-2"
        >
          <span className="truncate text-sm text-foreground" title={item.name}>
            {item.name}
          </span>
          <span
            aria-hidden="true"
            className="h-2 overflow-hidden rounded-full bg-muted"
          >
            <span
              className={`block h-full rounded-full ${barColor}`}
              style={{ width: `${Math.max((item.value / max) * 100, 2)}%` }}
            />
          </span>
          <span className="text-sm tabular-nums text-muted-foreground">
            {formatPrice(item.value)}
          </span>
        </li>
      ))}
      <li className="sr-only">{title}</li>
    </ul>
  );
}
