import { formatPrice } from '@/lib/format';
import type { DailyFlowPoint } from '@/lib/dashboard';

interface DailyFlowChartProps {
  /** One point per day, in the order of the days. */
  points: DailyFlowPoint[];
}

/** The drawing area of the chart, in its own units (the SVG scales it). */
const WIDTH = 720;
const HEIGHT = 200;
const TOP = 12;
const BOTTOM = 26;
const PLOT_HEIGHT = HEIGHT - TOP - BOTTOM;

/**
 * What entered the store and what left it, day by day.
 *
 * Two bars per day: green for what entered (the purchases) and red for what
 * left (the production and the waste). The money is in soles, because that
 * is the only measure that is the same for every insumo.
 *
 * The chart is drawn by hand, with SVG: the panel needs two colors and a
 * legend, and that does not deserve a charting library.
 */
export function DailyFlowChart({ points }: DailyFlowChartProps) {
  const hasMovement = points.some(
    (point) => point.incoming > 0 || point.outgoing > 0,
  );

  if (!hasMovement) {
    return (
      <p className="text-sm text-muted-foreground">
        No hay compras ni salidas registradas en los últimos 30 días.
      </p>
    );
  }

  const max = Math.max(
    ...points.map((point) => Math.max(point.incoming, point.outgoing)),
    1,
  );
  const groupWidth = WIDTH / points.length;
  const barWidth = Math.max(groupWidth / 2 - 1, 1);

  return (
    <div className="space-y-3">
      <ul className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        <li className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="size-3 rounded-sm bg-emerald-600 dark:bg-emerald-500"
          />
          Entró al almacén
        </li>
        <li className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="size-3 rounded-sm bg-destructive"
          />
          Salió del almacén
        </li>
      </ul>

      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-48 w-full"
        role="img"
        aria-label="Entradas y salidas del almacén por día, en soles, de los últimos 30 días"
      >
        <line
          x1={0}
          x2={WIDTH}
          y1={TOP + PLOT_HEIGHT}
          y2={TOP + PLOT_HEIGHT}
          className="stroke-border"
          strokeWidth={1}
        />

        {points.map((point, index) => {
          const x = index * groupWidth;
          const incomingHeight =
            (point.incoming / max) * PLOT_HEIGHT;
          const outgoingHeight = (point.outgoing / max) * PLOT_HEIGHT;
          const showLabel = index % 5 === 0 || index === points.length - 1;

          return (
            <g key={point.day}>
              <title>
                {`${point.label}: entraron ${formatPrice(point.incoming)}, salieron ${formatPrice(point.outgoing)}`}
              </title>
              {point.incoming > 0 && (
                <rect
                  x={x}
                  y={TOP + PLOT_HEIGHT - incomingHeight}
                  width={barWidth}
                  height={incomingHeight}
                  rx={1}
                  className="fill-emerald-600 dark:fill-emerald-500"
                />
              )}
              {point.outgoing > 0 && (
                <rect
                  x={x + barWidth}
                  y={TOP + PLOT_HEIGHT - outgoingHeight}
                  width={barWidth}
                  height={outgoingHeight}
                  rx={1}
                  className="fill-destructive"
                />
              )}
              {showLabel && (
                <text
                  x={x + groupWidth / 2}
                  y={HEIGHT - 8}
                  textAnchor="middle"
                  className="fill-muted-foreground text-[10px]"
                >
                  {point.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {/* The same numbers, for the screen readers. */}
      <ul className="sr-only">
        {points.map((point) => (
          <li key={point.day}>
            {`${point.label}: entraron ${formatPrice(point.incoming)}, salieron ${formatPrice(point.outgoing)}`}
          </li>
        ))}
      </ul>
    </div>
  );
}
