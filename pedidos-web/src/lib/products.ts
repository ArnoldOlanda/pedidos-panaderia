import { api } from './api';

/**
 * Where a product stands in the catalog.
 *
 * `VISIBLE` is the normal state: in the menu and orderable. `HIDDEN` takes
 * it out of the public catalog (it stays in the panel). `SOLD_OUT` leaves it
 * in the menu, marked as exhausted, but it cannot be ordered.
 */
export type ProductVisibility = 'VISIBLE' | 'HIDDEN' | 'SOLD_OUT';

/**
 * A product as the public catalog shows it.
 *
 * The catalog is permanent: there is no closing date and no daily closing.
 * The cost, the profit and the margin are not here: they belong to the panel
 * of the business, not to the public catalog.
 */
export interface Product {
  id: string;
  name: string;
  price: number;
  /** Whether the product is exhausted: it is visible but not orderable. */
  soldOut: boolean;
  /**
   * The photograph of the product, or `null` when it has none.
   *
   * A product without a photograph is not broken: the public view shows the
   * brand mark in its place.
   */
  imageUrl: string | null;
  /** What the product is, in words. */
  description: string | null;
  /**
   * Units available right now.
   *
   * It is `null` when the product has no stock control: the null says "the
   * stock of this product is not counted", not "there is nothing left".
   */
  available: number | null;
  /** When what is available expires (ISO), or null when there is none. */
  nextExpiry: string | null;
  createdAt: string;
}

/**
 * A product as the panel of the business shows it.
 *
 * It adds the numbers of the recipe (cost, profit and margin) and the
 * visibility, which is handled from the panel.
 */
export interface PanelProduct extends Product {
  recipeId: string;
  recipeName: string;
  /** The production cost of the recipe. */
  cost: number;
  /** The profit: the sale price minus the production cost. */
  profit: number;
  /** The margin of the recipe, in percent. */
  margin: number;
  visibility: ProductVisibility;
  /**
   * Whether the product is sold from its production batches.
   *
   * A cake is made in batches and expires; a pack of napkins is not.
   */
  stockTracked: boolean;
  createdById: string;
  createdByName: string;
}

/** What the publication of a product needs: the recipe and the name. */
export interface CreateProductInput {
  recipeId: string;
  name: string;
  /** The photograph of the product, when it is published with one. */
  imageUrl?: string;
  /** What the product is, in words. */
  description?: string;
}

/**
 * The listing of a product: its name, its photograph and its description.
 *
 * The three fields are optional: a request that carries none of them has
 * nothing to change.
 */
export interface UpdateProductListingInput {
  name?: string;
  /** `null` takes the photograph away. */
  imageUrl?: string | null;
  /** `null` takes the description away. */
  description?: string | null;
}

/**
 * The public catalog: the permanent entries of the menu.
 *
 * The exhausted ones are in it, marked as such; the hidden ones are out.
 */
export async function listCatalogProducts(): Promise<Product[]> {
  const { data } = await api.get<Product[]>('/products/catalog');
  return data;
}

/**
 * The catalog of the business, for the panel.
 *
 * Every product of the business is here, the hidden ones included: the panel
 * is where they are brought back.
 */
export async function listPanelProducts(): Promise<PanelProduct[]> {
  const { data } = await api.get<PanelProduct[]>('/products');
  return data;
}

/**
 * One product of the public catalog.
 *
 * A hidden product answers 404: it is not there for the buyer.
 */
export async function getProduct(id: string): Promise<Product> {
  const { data } = await api.get<Product>(`/products/${id}`);
  return data;
}

/**
 * Publishes a product.
 *
 * The price is not sent: it comes from the recipe, which already knows the
 * cost of the ingredients, the labour and the utility.
 */
export async function createProduct(input: CreateProductInput): Promise<PanelProduct> {
  const { data } = await api.post<PanelProduct>('/products', input);
  return data;
}

/** Renames a product. Only the name moves: the price comes from the recipe. */
export async function renameProduct(id: string, name: string): Promise<PanelProduct> {
  const { data } = await api.patch<PanelProduct>(`/products/${id}`, { name });
  return data;
}

/**
 * Changes the listing of a product: its name, its photograph and its
 * description.
 *
 * The price does not move: it comes from the recipe.
 */
export async function updateProductListing(
  id: string,
  input: UpdateProductListingInput,
): Promise<PanelProduct> {
  const { data } = await api.patch<PanelProduct>(`/products/${id}`, input);
  return data;
}

/**
 * Moves a product in the catalog: visible, hidden or exhausted.
 *
 * The visibility is the backend's business: the client asks for a state and
 * the server moves the product there.
 */
export async function updateProductVisibility(
  id: string,
  visibility: ProductVisibility,
): Promise<PanelProduct> {
  const { data } = await api.patch<PanelProduct>(`/products/${id}/visibility`, {
    visibility,
  });
  return data;
}

/**
 * Turns the stock control of a product on or off.
 *
 * With the control on, the product is sold from its production batches; with
 * it off, it keeps being sold as before, without stock.
 */
export async function updateProductStock(
  id: string,
  stockTracked: boolean,
): Promise<PanelProduct> {
  const { data } = await api.patch<PanelProduct>(`/products/${id}/stock`, {
    stockTracked,
  });
  return data;
}
