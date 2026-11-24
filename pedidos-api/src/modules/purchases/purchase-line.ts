/**
 * The numbers of a line of a purchase.
 *
 * The line is stored in the **usage unit** of the ingredient ("3000 g at
 * 0.0065 the g"), because that is the unit the stock and the recipes speak,
 * and the business thinks in the **purchase unit** ("3 KG at S/ 6.50 the
 * KG"). The conversion is the one of the ingredient: how many usage units
 * are in one purchase unit.
 *
 * The helpers live in their own file because two services need them (the
 * purchases and the catalog of the suppliers) and a shared file does not
 * create a dependency between them.
 */

/** A line of a purchase, with the ingredient it belongs to. */
export interface PurchaseLineUnits {
  /** How much was bought, in usage units. */
  quantity: number;
  /** What one usage unit cost. */
  unitPrice: number;
  /** The ingredient of the line, when it is loaded. */
  ingredient?: { conversionFactor: number } | null;
}

/** The line in the unit the business thinks in. */
export function purchaseUnits(line: PurchaseLineUnits): {
  purchaseQuantity: number;
  purchaseUnitPrice: number;
} {
  const factor = line.ingredient?.conversionFactor || 1;
  return {
    purchaseQuantity: line.quantity / factor,
    purchaseUnitPrice: line.unitPrice * factor,
  };
}

/**
 * What the line cost.
 *
 * It is the price of the purchase unit times the amount of purchase units:
 * the total of the purchase is the sum of these, and it is derived from the
 * lines, never stored.
 */
export function purchaseLineTotal(line: PurchaseLineUnits): number {
  const { purchaseQuantity, purchaseUnitPrice } = purchaseUnits(line);
  return purchaseQuantity * purchaseUnitPrice;
}
