export interface CombinableFactor {
  value: number;
  /** Whether the running result is multiplied or divided by this Factor. */
  operation: 'multiply' | 'divide';
}

/** Combines the Factors of a Breakdown, in order, into one quantity. */
export function combineFactors(factors: readonly CombinableFactor[]): number {
  return factors.reduce(
    (result, factor) =>
      factor.operation === 'divide'
        ? result / factor.value
        : result * factor.value,
    1,
  );
}
