export type MissDirection = 'too high' | 'too low' | 'exact';

export interface MissFactor {
  /** How many times too high or too low: 1 is perfect, lower is better. */
  factor: number;
  direction: MissDirection;
}

/**
 * Compares an Estimate with the True Answer: the larger of
 * estimate ÷ true answer and true answer ÷ estimate, with its direction.
 */
export function missFactor(estimate: number, trueAnswer: number): MissFactor {
  assertPositiveInteger(estimate, 'Estimate');
  assertPositiveInteger(trueAnswer, 'True Answer');
  if (estimate > trueAnswer) {
    return { factor: estimate / trueAnswer, direction: 'too high' };
  }
  if (estimate < trueAnswer) {
    return { factor: trueAnswer / estimate, direction: 'too low' };
  }
  return { factor: 1, direction: 'exact' };
}

function assertPositiveInteger(value: number, name: string): void {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new RangeError(
      `Expected the ${name} to be an integer of at least 1, received ${value}`,
    );
  }
}
