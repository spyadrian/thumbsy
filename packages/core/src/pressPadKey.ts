export type PadDigit =
  '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';

/** A key of the number pad: a digit or delete. There is no decimal key. */
export type PadKey = PadDigit | 'delete';

/**
 * The most digits an Estimate can have on the number pad: up to
 * 999,999,999,999,999, which keeps every Estimate an exact integer.
 */
export const maxEstimateDigits = 15;

/**
 * Returns the digits of the Estimate being typed after one key of the
 * number pad is pressed. A zero typed first and a digit beyond
 * maxEstimateDigits are ignored, so the digits are always empty or an
 * integer of at least 1.
 */
export function pressPadKey(digits: string, key: PadKey): string {
  if (key === 'delete') return digits.slice(0, -1);
  if (key === '0' && digits === '') return digits;
  if (digits.length >= maxEstimateDigits) return digits;
  return digits + key;
}
