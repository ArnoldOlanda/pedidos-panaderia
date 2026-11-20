import { cn } from '@/lib/utils';
import type { Product } from '@/lib/products';
import { BrandMark } from './brand-mark';

interface ProductMediaProps {
  product: Product;
  /** The shape of the frame that holds the photograph. */
  aspectClassName?: string;
  className?: string;
  /** The photograph of the first screen loads right away. */
  priority?: boolean;
}

/**
 * The photograph of a product, in its frame.
 *
 * The frame keeps the shape of the grid and the photograph fills it: the
 * same frame everywhere. A product without a photograph shows the mark of
 * the bakery instead, so the frame is never empty.
 */
export function ProductMedia({
  product,
  aspectClassName = 'aspect-[4/3]',
  className,
  priority = false,
}: ProductMediaProps) {
  return (
    <div className={cn('motion-frame overflow-hidden bg-muted', aspectClassName, className)}>
      {product.imageUrl ? (
        <img
          src={product.imageUrl}
          alt={product.name}
          className="h-full w-full object-cover"
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
        />
      ) : (
        <BrandMark name={product.name} />
      )}
    </div>
  );
}
