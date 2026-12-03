import { isCalendarDate, recordCompletion, type Streak } from '@thumbsy/core';

const storageKey = 'thumbsy.streak';

/**
 * Records on this device that the Daily Set of a calendar date is completed
 * and returns the Streak that follows. The Streak lives in local storage only;
 * the server knows nothing of it. Recording the same date again changes
 * nothing.
 */
export function recordStreak(date: string): Streak {
  const streak = recordCompletion(storedStreak(), date);
  localStorage.setItem(storageKey, JSON.stringify(streak));
  return streak;
}

/** The stored Streak, or none when missing or unreadable. */
function storedStreak(): Streak | undefined {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '');
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'length' in parsed &&
      'lastDate' in parsed &&
      Number.isSafeInteger(parsed.length) &&
      typeof parsed.length === 'number' &&
      parsed.length >= 1 &&
      typeof parsed.lastDate === 'string' &&
      isCalendarDate(parsed.lastDate)
    ) {
      return { length: parsed.length, lastDate: parsed.lastDate };
    }
  } catch {
    // Missing or not JSON: start over.
  }
  return undefined;
}
