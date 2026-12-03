const plainDigits = /^[1-9]\d*$/;
const groupedDigits = /^[1-9]\d{0,2}(,\d{3})+$/;

/**
 * Reads the text a Player typed as an Estimate: an integer of at least 1,
 * written plainly or with its thousands grouped by commas.
 * Returns undefined for anything else, so that it cannot be sent.
 */
export function parseEstimate(text: string): number | undefined {
  const trimmed = text.trim();
  if (!plainDigits.test(trimmed) && !groupedDigits.test(trimmed)) {
    return undefined;
  }
  const value = Number(trimmed.replaceAll(',', ''));
  return Number.isSafeInteger(value) ? value : undefined;
}
