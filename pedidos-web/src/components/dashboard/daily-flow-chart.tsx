import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { formatAxisPrice, formatPrice } from '@/lib/format';
import type { DailyFlowPoint } from '@/lib/dashboard';
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';

interface DailyFlowChartProps {
  /** One point per day, in the order of the days. */
  points: DailyFlowPoint[];
}

/**
 * The colors of the chart, taken from the tokens of the design system:
 * green for what entered, red for what left.
 */
const chartConfig = {
  entradas: {
    label: 'Entró al almacén',
    color: 'var(--success-foreground)',
  },
  salidas: {
    label: 'Salió del almacén',
    color: 'var(--destructive)',
  },
} satisfies ChartConfig;

/**
 * What entered the store and what left it, day by day.
 *
 * Two bars per day: green for what entered (the purchases) and red for what
 * left (the production and the waste). The money is in soles, because that
 * is the only measure that is the same for every insumo.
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

  const data = points.map((point) => ({
    label: point.label,
    entradas: point.incoming,
    salidas: point.outgoing,
  }));

  return (
    <ChartContainer
      config={chartConfig}
      className="aspect-auto h-64 w-full"
    >
      <BarChart data={data} margin={{ left: 4, right: 4, top: 8 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={24}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={52}
          tickFormatter={formatAxisPrice}
        />
        <ChartTooltip
          cursor={{ fill: 'var(--muted)' }}
          content={
            <ChartTooltipContent
              formatter={(value) => formatPrice(Number(value))}
            />
          }
        />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar
          dataKey="entradas"
          fill="var(--color-entradas)"
          radius={[2, 2, 0, 0]}
        />
        <Bar
          dataKey="salidas"
          fill="var(--color-salidas)"
          radius={[2, 2, 0, 0]}
        />
      </BarChart>
    </ChartContainer>
  );
}
