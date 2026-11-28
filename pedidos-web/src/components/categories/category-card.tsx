import type { CategoryView } from '@/lib/categories';
import { Card, CardContent } from '@/components/ui/card';
import { CategoryActions } from './category-actions';

interface CategoryCardProps {
  category: CategoryView;
  /** How many products of the panel are in this category. */
  productCount: number;
  onEdit: () => void;
  onDelete: () => void;
  isDeleting: boolean;
}

/**
 * The mobile representation of a category.
 *
 * It mirrors the card idiom of the other CRUD screens: the root `article`,
 * then the `Card`, then the `CardContent`. The name is a real `h3`, so it
 * nests under the `h2` of the section that lists the categories.
 */
export function CategoryCard({
  category,
  productCount,
  onEdit,
  onDelete,
  isDeleting,
}: CategoryCardProps) {
  return (
    <article>
      <Card>
        <CardContent className="space-y-3">
          <h3 className="font-heading text-lg font-semibold">
            {category.name}
          </h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Productos</dt>
            <dd>{`${productCount}`}</dd>
            <dt className="text-muted-foreground">Orden</dt>
            <dd>{`${category.position}`}</dd>
          </dl>
          <CategoryActions
            category={category}
            productCount={productCount}
            onEdit={onEdit}
            onDelete={onDelete}
            isDeleting={isDeleting}
          />
        </CardContent>
      </Card>
    </article>
  );
}
