import {
  audienceFiguresResponse,
  type AudienceFiguresResponse,
} from '@thumbsy/contract';
import { sql } from 'drizzle-orm';
import type { Database } from './database';

interface FiguresRow {
  date: string;
  playersWithAnEstimate: number | string;
  playersWhoCompleted: number | string;
  playersWhoCameBack: number | string;
}

/**
 * Per Daily Set date, counts the Players who sent at least one Estimate, those
 * who sent all three, and those who also sent one on the next date. Computed
 * only from stored Estimates.
 */
export async function readAudienceFigures(
  db: Database,
): Promise<AudienceFiguresResponse> {
  const [rows] = (await db.execute(sql`
    SELECT
      DATE_FORMAT(played.daily_set_date, '%Y-%m-%d') AS date,
      COUNT(*) AS playersWithAnEstimate,
      CAST(SUM(played.estimates = 3) AS UNSIGNED) AS playersWhoCompleted,
      CAST(SUM(EXISTS (
        SELECT 1 FROM estimates AS next
        WHERE next.player_id = played.player_id
          AND next.daily_set_date = played.daily_set_date + INTERVAL 1 DAY
      )) AS UNSIGNED) AS playersWhoCameBack
    FROM (
      SELECT player_id, daily_set_date, COUNT(*) AS estimates
      FROM estimates
      GROUP BY player_id, daily_set_date
    ) AS played
    GROUP BY played.daily_set_date
    ORDER BY played.daily_set_date
  `)) as unknown as [FiguresRow[]];
  return audienceFiguresResponse.parse({
    dates: rows.map((row) => ({
      date: row.date,
      playersWithAnEstimate: Number(row.playersWithAnEstimate),
      playersWhoCompleted: Number(row.playersWhoCompleted),
      playersWhoCameBack: Number(row.playersWhoCameBack),
    })),
  });
}
