import type { QuestionResponse } from '@thumbsy/contract';
import { asc } from 'drizzle-orm';
import type { Database } from './database';
import { questions } from './schema';

/** The question every Player sees until Daily Sets exist (ticket 04). */
export async function readCurrentQuestion(
  db: Database,
): Promise<QuestionResponse | undefined> {
  const [question] = await db
    .select({
      id: questions.id,
      wording: questions.wording,
      unit: questions.unit,
    })
    .from(questions)
    .orderBy(asc(questions.id))
    .limit(1);
  return question;
}
