import { format } from 'date-fns';
import { DatePicker, type DatePickerProps } from '@/components/ui/date-picker';

type DateFieldProps = Omit<DatePickerProps, 'value' | 'onChange'> & {
  /** A calendar day as `yyyy-MM-dd`, or an empty string when there is none. */
  value: string;
  onValueChange: (value: string) => void;
};

/** `yyyy-MM-dd` to a Date at local midnight; undefined when empty or invalid. */
function parseDay(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/**
 * The date field of the forms and filters: the shadcn date picker, speaking
 * the `yyyy-MM-dd` strings the screens already keep in their state.
 *
 * It replaces `<input type="date">`, whose look and calendar depend on the
 * browser. An empty string means "no date", and `clearable` lets the person
 * go back to it.
 */
function DateField({ value, onValueChange, ...props }: DateFieldProps) {
  return (
    <DatePicker
      {...props}
      value={parseDay(value)}
      onChange={(date) => onValueChange(date ? format(date, 'yyyy-MM-dd') : '')}
    />
  );
}

export { DateField };
