import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  XAxis,
  YAxis,
} from 'recharts';
import { formatAxisPrice, formatPrice } from '@/lib/format';
import type { IngredientAmount } from '@/lib/dashboard';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';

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

  const chartConfig = {
    valor: {
      label: title,
      color:
        tone === 'destructive'
          ? 'var(--destructive)'
          : 'var(--primary)',
    },
  } satisfies ChartConfig;

  const data = items.map((item) => ({
    name: item.name,
    valor: item.value,
  }));

  return (
    <ChartContainer
      config={chartConfig}
      className="aspect-auto w-full"
      style={{ height: Math.max(data.length * 44, 120) }}
    >
      <BarChart
        data={data}
        layout="vertical"
        margin={{ left: 4, right: 64, top: 4 }}
      >
        <CartesianGrid horizontal={false} strokeDasharray="3 3" />
        <XAxis
          type="number"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          tickCount={4}
          tickFormatter={formatAxisPrice}
        />
        <YAxis
          type="category"
          dataKey="name"
          tickLine={false}
          axisLine={false}
          width={110}
        />
        <ChartTooltip
          cursor={{ fill: 'var(--muted)' }}
          content={
            <ChartTooltipContent
              hideLabel
              formatter={(value) => formatPrice(Number(value))}
            />
          }
        />
        <Bar
          dataKey="valor"
          fill="var(--color-valor)"
          radius={[0, 4, 4, 0]}
        >
          {/* The money at the end of each bar: the tooltip is extra, this
              is what the person reads without moving the mouse. */}
          <LabelList
            dataKey="valor"
            position="right"
            offset={8}
            formatter={(value) => formatPrice(Number(value))}
            className="fill-muted-foreground text-xs"
          />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}
