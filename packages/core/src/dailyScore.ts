/**
 * Sums up a Daily Set: the geometric mean of its Miss Factors. 1 is perfect
 * and lower is better; one very bad Estimate weighs no more than its ratio.
 */
export function dailyScore(missFactors: readonly number[]): number {
  if (missFactors.length === 0) {
    throw new RangeError('Expected at least one Miss Factor, received none');
  }
  for (const factor of missFactors) {
    if (!Number.isFinite(factor) || factor < 1) {
      throw new RangeError(
        `Expected a Miss Factor of at least 1, received ${factor}`,
      );
    }
  }
  const meanLog =
    missFactors.reduce((sum, factor) => sum + Math.log(factor), 0) /
    missFactors.length;
  return Math.exp(meanLog);
}
