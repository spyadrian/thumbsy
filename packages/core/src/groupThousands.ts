/**
 * Writes an integer with its thousands grouped by commas, such as 1,234,567.
 */
export function groupThousands(value: number): string {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Expected a safe integer, received ${value}`);
  }
  const digits = Math.abs(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return value < 0 ? `-${digits}` : digits;
}
