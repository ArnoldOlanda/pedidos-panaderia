import { cn } from '@/lib/utils';

/**
 * The mark of the bakery, in the place of a photograph.
 *
 * A product without a photograph is not a broken product: it shows its name
 * over the brand colour. There is never an empty frame and never an image
 * with nothing to load.
 */
export function BrandMark({ name, className }: { name: string; className?: string }) {
  return (
    <div
      className={cn(
        'flex h-full w-full items-center justify-center bg-primary px-4 py-6 text-center',
        className,
      )}
    >
      <span className="line-clamp-3 font-heading text-lg font-semibold tracking-tight text-primary-foreground">
        {name}
      </span>
    </div>
  );
}
