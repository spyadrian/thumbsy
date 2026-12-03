import { useState } from 'react';
import { recordStreak } from './streakStorage';

/**
 * The Player's Streak, shown once the Daily Set of a date is completed:
 * showing it records that completion on this device. Unstyled.
 */
export function Streak({ date }: { date: string }) {
  const [streak] = useState(() => recordStreak(date));
  return (
    <p>
      Streak: {streak.length} {streak.length === 1 ? 'day' : 'days'} in a row
    </p>
  );
}
