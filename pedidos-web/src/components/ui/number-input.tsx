import * as React from "react"
import { Input } from "@/components/ui/input"

type NumberInputProps = Omit<
  React.ComponentProps<typeof Input>,
  "type" | "value" | "defaultValue" | "onChange"
> & {
  /** The committed number. `NaN` means "nothing valid typed yet". */
  value: number
  /**
   * Called on every edit with the parsed number, or `NaN` while the field is
   * empty or unparsable. Callers validate with `Number.isFinite`.
   */
  onValueChange: (value: number) => void
}

function format(value: number): string {
  return Number.isFinite(value) ? String(value) : ""
}

/**
 * `<input type="number">` that keeps the typed text locally.
 *
 * A controlled number input bound straight to a `number` state cannot be
 * emptied: clearing it parses to 0 (or is ignored), and the 0 is rendered
 * back immediately. Here the raw text lives in this component, so the field
 * can be empty while the user types a new number, and the parent only ever
 * receives numbers (`NaN` when empty).
 *
 * The text follows `value` when the parent changes it to something the text
 * does not already represent (clamping, resets); a parent that ignores an edit
 * keeps what was typed until blur. On blur the text snaps back
 * to the parent's value, so a field that was left empty or invalid shows what
 * the parent actually holds (an empty string when it holds `NaN`).
 */
function NumberInput({
  value,
  onValueChange,
  onBlur,
  ...props
}: NumberInputProps) {
  const [text, setText] = React.useState(() => format(value))
  const [lastValue, setLastValue] = React.useState(value)

  // Derived state during render: follow the parent only when its value
  // actually changed to something the text does not already represent
  // (clamping, resets). `Object.is` so NaN equals NaN. A parent that ignores
  // an edit (value unchanged) leaves the text alone until blur.
  if (!Object.is(lastValue, value)) {
    setLastValue(value)
    const parsed = text.trim() === "" ? NaN : Number(text)
    if (!Object.is(parsed, value)) setText(format(value))
  }

  return (
    <Input
      {...props}
      type="number"
      value={text}
      onChange={(event) => {
        const next = event.target.value
        setText(next)
        onValueChange(next.trim() === "" ? NaN : Number(next))
      }}
      onBlur={(event) => {
        setText(format(value))
        onBlur?.(event)
      }}
    />
  )
}

export { NumberInput }
