import type * as React from 'react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export interface ActionButtonProps extends React.ComponentProps<typeof Button> {
  /**
   * The description of the action.
   *
   * It is the text of the tooltip and, at the same time, the accessible
   * name of the button: the button carries only the icon, so without this
   * label a screen reader would announce an unnamed control.
   */
  label: string;
  /** The icon of the action. */
  icon: LucideIcon;
}

/**
 * An action of a row of a CRUD: only the icon, with the description in a
 * tooltip.
 *
 * The labels of the actions of a table eat the width that the data needs,
 * so the row shows the icons alone and the description appears on hover.
 * The mobile card list keeps the labels: there is no hover on a phone, and
 * the card has the width to spare.
 */
export function ActionButton({
  label,
  icon: Icon,
  variant = 'outline',
  size = 'icon-sm',
  disabled,
  className,
  ...props
}: ActionButtonProps) {
  const button = (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={disabled}
      aria-label={label}
      className={className}
      {...props}
    >
      <Icon aria-hidden="true" />
    </Button>
  );

  return (
    <Tooltip>
      {/* A disabled button does not fire the pointer events, so the trigger
          falls back to a wrapper that does. Without it the tooltip of a
          disabled action would never appear. */}
      <TooltipTrigger asChild>
        {disabled ? <span className="inline-flex">{button}</span> : button}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
