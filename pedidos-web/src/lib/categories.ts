import { api } from './api';

/**
 * A category of the catalog.
 *
 * A category is the group a product belongs to: a product has one category
 * at most, and a category can be empty.
 *
 * The slug is the name written the way a URL carries it, and it is what the
 * public catalog filters by.
 */
export interface CategoryView {
  id: string;
  name: string;
  /** The name written the way a URL carries it: lowercase and without accents. */
  slug: string;
  /** The place of the category in the catalog. */
  position: number;
  /**
   * How many products of the public catalog are in this category.
   *
   * It counts what the buyer can see: the hidden products of the panel are
   * not counted.
   */
  productCount: number;
  createdAt: string;
}

/** What the registration of a category needs. */
export interface CreateCategoryInput {
  name: string;
  /** The place of the category in the catalog. It goes last when it is not sent. */
  position?: number;
}

/** What the change of a category needs: what is not sent stays as it is. */
export interface UpdateCategoryInput {
  name?: string;
  position?: number;
}

/**
 * The categories of the catalog.
 *
 * The list is public: the buyer needs it to filter the catalog.
 */
export async function listCategories(): Promise<CategoryView[]> {
  const { data } = await api.get<CategoryView[]>('/categories');
  return data;
}

/** Registers a category. */
export async function createCategory(
  input: CreateCategoryInput,
): Promise<CategoryView> {
  const { data } = await api.post<CategoryView>('/categories', input);
  return data;
}

/** Changes a category: its name and its place in the catalog. */
export async function updateCategory(
  id: string,
  input: UpdateCategoryInput,
): Promise<CategoryView> {
  const { data } = await api.patch<CategoryView>(`/categories/${id}`, input);
  return data;
}

/** Removes a category. The products that were in it are left without one. */
export async function deleteCategory(id: string): Promise<void> {
  await api.delete(`/categories/${id}`);
}
