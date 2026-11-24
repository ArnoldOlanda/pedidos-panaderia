import { randomInt } from 'crypto';

/**
 * The length of a generated password.
 *
 * It is longer than the minimum the policy asks for (12), so a generated
 * password always passes it.
 */
export const GENERATED_PASSWORD_LENGTH = 16;

/**
 * The alphabets of the generator.
 *
 * The characters that can be confused with each other are left out on
 * purpose: a password that has to be read out loud or copied from a
 * printed sheet cannot carry a `0` next to an `O`, nor a `1` next to an
 * `l` or an `I`.
 */
const UPPERCASE = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWERCASE = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';
const SYMBOLS = '!@#$%^&*?-_=+';

const ALL_CHARACTERS = UPPERCASE + LOWERCASE + DIGITS + SYMBOLS;

/** One character of the given alphabet, with the entropy of the system. */
function pick(alphabet: string): string {
  return alphabet[randomInt(0, alphabet.length)];
}

/**
 * Generates one password.
 *
 * It has the four kinds of character the policy asks for (an uppercase
 * letter, a lowercase one, a digit and a symbol) and it is shuffled, so the
 * order does not tell which part was forced.
 *
 * The randomness comes from `node:crypto`: `Math.random` is not a source of
 * entropy for a credential.
 */
export function generatePassword(): string {
  const characters = [
    pick(UPPERCASE),
    pick(LOWERCASE),
    pick(DIGITS),
    pick(SYMBOLS),
  ];

  while (characters.length < GENERATED_PASSWORD_LENGTH) {
    characters.push(pick(ALL_CHARACTERS));
  }

  // Fisher-Yates, with the same source of randomness.
  for (let i = characters.length - 1; i > 0; i -= 1) {
    const j = randomInt(0, i + 1);
    const swap = characters[i];
    characters[i] = characters[j];
    characters[j] = swap;
  }

  return characters.join('');
}

/**
 * Generates several passwords at once.
 *
 * The owner can be offered a few of them and choose the one that is easier
 * to dictate, without the server having to keep any of them.
 */
export function generatePasswords(count: number): string[] {
  const total = Math.max(0, Math.floor(count));
  const passwords: string[] = [];
  for (let i = 0; i < total; i += 1) {
    passwords.push(generatePassword());
  }
  return passwords;
}
