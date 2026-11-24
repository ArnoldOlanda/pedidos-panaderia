/**
 * The days of the calendar of Lima.
 *
 * The shop works in Lima, and the boards are read by day: reading the day
 * in UTC would put the purchases of the evening of the previous day outside
 * the range the staff asked for.
 *
 * The helpers live in their own file because two modules need them (the
 * board of the orders and the board of the purchases) and a shared file
 * does not create a dependency between the modules.
 */

/** The first instant of a day of the calendar of Lima. */
export function limaDayStart(day: string): Date {
  return new Date(`${day}T00:00:00.000-05:00`);
}

/** The last instant of a day of the calendar of Lima. */
export function limaDayEnd(day: string): Date {
  return new Date(`${day}T23:59:59.999-05:00`);
}
