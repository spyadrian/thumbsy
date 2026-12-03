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
import { questions } from './schema';

export type PublishOutcome =
  | { ok: true; published: PublishQuestionsResponse }
  | { ok: false; status: 400; error: PublishQuestionsError };

/** Checks a publish request against the blocking criteria, then stores its questions. */
export async function receivePublishedQuestions(
  db: Database,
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
  return {
    ok: true,
    published: {
      questions: await publishQuestions(db, request.data.questions),
    },
  };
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
 * Stores valid questions by identifier, in one transaction: a new question
 * is added, a stored one is updated only if a field differs. Reports what
 * happened to each, in order.
 */
export async function publishQuestions(
  db: Database,
  published: readonly QuestionFile[],
): Promise<PublishedQuestion[]> {
  if (published.length === 0) return [];
  return db.transaction(async (tx) => {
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
        .set(values)
        .where(eq(questions.id, question.id));
      outcomes.push({ id: question.id, outcome: 'updated', changed });
    }
    return outcomes;
  });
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
