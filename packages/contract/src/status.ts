import { z } from 'zod';

/** Placeholder operation proving that the server reaches its database. */
export const statusPath = '/api/status';

export const statusResponse = z.object({
  databaseVersion: z.string().min(1),
  databaseUptimeSeconds: z.number().int().nonnegative(),
});

export type StatusResponse = z.infer<typeof statusResponse>;
