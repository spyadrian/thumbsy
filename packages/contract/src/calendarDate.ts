import { isCalendarDate } from '@thumbsy/core';
import { z } from 'zod';

/** A calendar date, written YYYY-MM-DD, such as the Player's local date. */
export const calendarDate = z
  .string()
  .refine(isCalendarDate, 'Expected a calendar date written YYYY-MM-DD');
