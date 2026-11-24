import {
  base32Encode,
  generateTotpCode,
  matchTotpStep,
  verifyTotpCode,
} from './two-factor-crypto';

/**
 * The anti-replay of the TOTP code.
 *
 * A code of the authenticator app is valid for thirty seconds, and the
 * server tolerates one step on each side to absorb the drift of the clock
 * of the phone. Without remembering the step that was accepted, the same
 * code could be used twice inside that window and open two sessions.
 *
 * The step that was accepted is what makes the code single-use: it is
 * claimed with a conditional update, and the claim only wins when it is
 * newer than the last one.
 */

/** The secret of the test vectors of RFC 6238. */
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890', 'ascii'));

/** A moment in time and the step of TOTP it belongs to. */
const NOW = 1_700_000_000_000;
const STEP = Math.floor(NOW / 1000 / 30);

/** The length of a step, in milliseconds. */
const STEP_MS = 30_000;

describe('the step of a TOTP code', () => {
  it('returns the step of the code of the current moment', () => {
    const code = generateTotpCode(RFC_SECRET, NOW);

    expect(matchTotpStep(RFC_SECRET, code, { timestamp: NOW })).toBe(STEP);
  });

  it('returns the step of the previous and of the next one', () => {
    // The window covers the neighbouring steps: the clock of a phone
    // drifts, and the answer says which step the code belongs to.
    const previous = generateTotpCode(RFC_SECRET, NOW - STEP_MS);
    const next = generateTotpCode(RFC_SECRET, NOW + STEP_MS);

    expect(matchTotpStep(RFC_SECRET, previous, { timestamp: NOW })).toBe(
      STEP - 1,
    );
    expect(matchTotpStep(RFC_SECRET, next, { timestamp: NOW })).toBe(STEP + 1);
  });

  it('returns null for a code of a step outside the window', () => {
    const old = generateTotpCode(RFC_SECRET, NOW - 3 * STEP_MS);

    expect(matchTotpStep(RFC_SECRET, old, { timestamp: NOW })).toBeNull();
  });

  it('returns null for a code that is not six digits', () => {
    expect(matchTotpStep(RFC_SECRET, '12345', { timestamp: NOW })).toBeNull();
    expect(matchTotpStep(RFC_SECRET, 'abcdef', { timestamp: NOW })).toBeNull();
    expect(matchTotpStep(RFC_SECRET, '', { timestamp: NOW })).toBeNull();
  });

  it('returns null for a secret that is not base32', () => {
    const code = generateTotpCode(RFC_SECRET, NOW);

    expect(matchTotpStep('not base32!', code, { timestamp: NOW })).toBeNull();
  });

  it('ignores the spaces and the dashes of a copied code', () => {
    const code = generateTotpCode(RFC_SECRET, NOW);
    const spaced = `${code.slice(0, 3)} ${code.slice(3)}`;

    expect(matchTotpStep(RFC_SECRET, spaced, { timestamp: NOW })).toBe(STEP);
  });

  it('compares the three steps of the window, without returning early', () => {
    // The time of the answer must not tell which step matched: the loop
    // always calculates the three steps of the window.
    const code = generateTotpCode(RFC_SECRET, NOW);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const spy = jest.spyOn(require('crypto'), 'createHmac');

    try {
      matchTotpStep(RFC_SECRET, code, { timestamp: NOW });

      expect(spy).toHaveBeenCalledTimes(3);
    } finally {
      spy.mockRestore();
    }
  });

  it('returns the oldest step when two steps produce the same code', () => {
    // It is practically impossible, but it does happen: two neighbouring
    // steps can give the same six digits. The oldest one wins, so a phone
    // whose clock is ahead does not have to wait thirty seconds for the
    // next code.
    const secret = 'FEDG4BWRM3QGK7GBUGES3SDTSG4WPMN2';
    const code = generateTotpCode(secret, NOW + STEP_MS);

    expect(matchTotpStep(secret, code, { timestamp: NOW })).toBe(STEP - 1);
  });
});

describe('the verification of a code', () => {
  it('is the wrapper of the step: it only says whether there is one', () => {
    const code = generateTotpCode(RFC_SECRET, NOW);
    const old = generateTotpCode(RFC_SECRET, NOW - 3 * STEP_MS);

    expect(verifyTotpCode(RFC_SECRET, code, { timestamp: NOW })).toBe(true);
    expect(verifyTotpCode(RFC_SECRET, old, { timestamp: NOW })).toBe(false);
  });
});
