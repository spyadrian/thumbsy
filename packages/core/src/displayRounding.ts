/**
 * Writes a Miss Factor or a Daily Score for display: one decimal below 10,
 * such as 1.3, whole numbers from 10 up, such as 12, grouped by commas.
 * The one display rounding rule for both, so that they always read alike.
 */
export function formatMissFactor(factor: number): string {
  return factor.toLocaleString('en', {
    maximumFractionDigits: factor < 9.95 ? 1 : 0,
  });
}

/**
 * Writes a Factor of a Breakdown for display, grouped by commas and with
 * up to three decimals, such as 86,400 or 0.125.
 */
export function formatFactorValue(value: number): string {
  return value.toLocaleString('en', { maximumFractionDigits: 3 });
}
