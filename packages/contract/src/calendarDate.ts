import { z } from 'zod';

/** A calendar date, written YYYY-MM-DD, such as the Player's local date. */
export const calendarDate = z.iso.date();
