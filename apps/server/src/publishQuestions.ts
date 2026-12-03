import {
  publishQuestionsRequest,
  type PublishedQuestion,
  type PublishQuestionsError,
  type PublishQuestionsResponse,
  type QuestionField,
  type QuestionFile,
} from '@thumbsy/contract';
import { eq, inArray } from 'drizzle-orm';
import { isDeepStrictEqual } from 'node:util';
import type { Database } from './database';
import type { DistributionCache } from './distributionCache';
import { questions } from './schema';

export type PublishOutcome =
  | { ok: true; published: PublishQuestionsResponse }
  | { ok: false; status: 400; error: PublishQuestionsError };

/**
 * Checks a publish request against the blocking criteria, then stores its
 * questions. The Distributions of corrected questions are dropped from the
 * cache, so that they are recounted around the corrected True Answer.
 */
export async function receivePublishedQuestions(
  db: Database,
  distributionCache: DistributionCache,
  body: unknown,
): Promise<PublishOutcome> {
  const request = publishQuestionsRequest.safeParse(body);
  if (!request.success) {
    return {
      ok: false,
      status: 400,
      error: {
        error: 'invalid-questions',
        issues: request.error.issues.map((issue) => describeIssue(body, issue)),
      },
    };
  }
  const published = await publishQuestions(db, request.data.questions);
  for (const question of published) {
    if (question.outcome === 'updated' && isCorrection(question.changed)) {
      distributionCache.dropQuestion(question.id);
    }
  }
  return { ok: true, published: { questions: published } };
}

const fields: readonly QuestionField[] = [
  'wording',
  'frame',
  'unit',
  'trueAnswer',
  'sources',
  'breakdown',
];

/**
 * The fields whose change makes Players' results differ: a new unit changes
 * what the True Answer and every Estimate counted.
 */
const correctedFields: readonly QuestionField[] = [
  'unit',
  'trueAnswer',
  'sources',
  'breakdown',
];

/** Whether an update changes what a reveal shows, rather than how the question reads. */
export function isCorrection(changed: readonly QuestionField[]): boolean {
  return changed.some((field) => correctedFields.includes(field));
}

/**
 * Stores valid questions by identifier, in one transaction: a new question
 * is added, a stored one is updated only if a field differs. Reports what
 * happened to each, in order. An update of a field in `correctedFields`
 * marks the question corrected, for good.
 */
export async function publishQuestions(
  db: Database,
  published: readonly QuestionFile[],
): Promise<PublishedQuestion[]> {
  if (published.length === 0) return [];
  return db.transaction(
    async (tx) => {
      const stored = await tx
        .select()
        .from(questions)
        .where(
          inArray(
            questions.id,
            published.map((question) => question.id),
          ),
        )
        .for('update');
      const storedById = new Map(stored.map((row) => [row.id, row]));

      const outcomes: PublishedQuestion[] = [];
      for (const question of published) {
        const row = storedById.get(question.id);
        const values = {
          wording: question.wording,
          frame: question.frame,
          unit: question.unit,
          trueAnswer: question.trueAnswer,
          sources: question.sources,
          breakdown: question.breakdown,
        };
        if (!row) {
          await tx.insert(questions).values({ id: question.id, ...values });
          outcomes.push({ id: question.id, outcome: 'added' });
          continue;
        }
        const changed = fields.filter(
          (field) => !isDeepStrictEqual(row[field], values[field]),
        );
        if (changed.length === 0) {
          outcomes.push({ id: question.id, outcome: 'unchanged' });
          continue;
        }
        await tx
          .update(questions)
          .set({ ...values, corrected: row.corrected || isCorrection(changed) })
          .where(eq(questions.id, question.id));
        outcomes.push({ id: question.id, outcome: 'updated', changed });
      }
      return outcomes;
    },
    // Under the default repeatable read, locking identifiers not stored yet
    // takes gap locks, and two publishes adding questions deadlock.
    { isolationLevel: 'read committed' },
  );
}

/** Names the question an issue is about, by identifier when it has one. */
function describeIssue(
  body: unknown,
  issue: { path: PropertyKey[]; message: string },
): string {
  const [, index, ...rest] = issue.path;
  if (typeof index !== 'number') return issue.message;
  const id = (body as { questions: { id?: unknown }[] }).questions[index]?.id;
  const name = typeof id === 'string' ? id : `question ${index + 1}`;
  const where = rest.length > 0 ? ` at ${rest.join('.')}` : '';
  return `${name}${where}: ${issue.message}`;
}
