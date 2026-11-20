/**
 * The photographs of the starter set.
 *
 * The business can put its own photograph in any product (a URL), but the
 * set below is what the panel offers out of the box: frames of a bakery at
 * work, under a licence that allows the use as long as the author is named.
 *
 * The credit of the set is **one line in the footer** of the public view,
 * which is where the licence asks for it.
 */
export interface StarterPhoto {
  /** The path the web serves the photograph from. */
  url: string;
  /** What the frame shows, for the person choosing it. */
  alt: string;
  /** The author of the photograph. */
  by: string;
  /** The name of the licence. */
  licence: string;
  /** The page of the licence. */
  licenceUrl: string;
}

/**
 * The frames the panel offers, in the order they are shown.
 *
 * They are photographs of the craft, not of a product: a bakery shows its
 * own cakes, and the business replaces them with its own photographs.
 */
export const STARTER_PHOTOS: StarterPhoto[] = [
  {
    url: '/photos/horno-pan.webp',
    alt: 'Hogazas de centeno en el suelo de piedra de un horno abierto',
    by: 'Johann Jaritz',
    licence: 'CC BY-SA 3.0 AT',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/3.0/at/deed.en/',
  },
  {
    url: '/photos/horno-bandeja.webp',
    alt: 'Horno de piedra con las puertas de hierro abiertas y una bandeja de hogazas',
    by: 'Johann Jaritz',
    licence: 'CC BY-SA 3.0 AT',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/3.0/at/deed.en/',
  },
  {
    url: '/photos/horno-pala.webp',
    alt: 'Puerta de hierro de un horno con una pala de madera apoyada',
    by: 'Chmee2',
    licence: 'CC BY 3.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/3.0/',
  },
  {
    url: '/photos/masa-madurando.webp',
    alt: 'Masa de centeno fermentando en cestas de paja y mimbre',
    by: 'Wald1siedel',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
];

/**
 * The credit of the photographs of the starter set, in one line.
 *
 * The licence asks for the author and the licence, and taste asks for the
 * credit to be one line and not a wall: this is that line. An author that
 * took two of the frames is named once.
 */
export const PHOTO_CREDIT_LINE = [
  ...new Map(
    STARTER_PHOTOS.map((photo) => [`${photo.by}|${photo.licence}`, photo]),
  ).values(),
]
  .map((photo) => `${photo.by} (${photo.licence})`)
  .join(' · ');
