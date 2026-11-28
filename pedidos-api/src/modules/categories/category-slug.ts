/**
 * The slug of a category: the name written the way a URL carries it.
 *
 * The accents are gone, the letters are lowercase and the spaces are
 * dashes: "Panadería" becomes "panaderia", "Torta de chocolate 1kg"
 * becomes "torta-de-chocolate-1kg".
 *
 * It is a pure function on purpose: the slug is derived, never invented.
 */
export function slugifyCategory(name: string): string {
  return name
    .normalize('NFD')
    // The accents are decomposed into a letter and a mark: the mark is
    // dropped and the letter stays.
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}
