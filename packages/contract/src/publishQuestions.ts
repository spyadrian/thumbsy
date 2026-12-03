import { z } from 'zod';
import { questionFile } from './question';

/** The maintainer route that stores published questions. Needs the admin secret. */
export const publishQuestionsPath = '/api/admin/questions';

export const publishQuestionsRequest = z.object({
  questions: z
    .array(questionFile)
    .min(1)
    .refine(
      (questions) =>
        new Set(questions.map((question) => question.id)).size ===
        questions.length,
      { message: 'each question identifier appears once' },
    ),
});

export type PublishQuestionsRequest = z.infer<typeof publishQuestionsRequest>;

/** The parts of a stored question a publish can change. */
export const questionField = z.enum([
  'wording',
  'frame',
  'unit',
  'trueAnswer',
  'sources',
  'breakdown',
]);

export type QuestionField = z.infer<typeof questionField>;

/**
 * What publishing did to one question: stored for the first time, changed,
 * or already stored as is. `changed` lists the fields an update changed,
 * so that a changed True Answer, Source or Breakdown can be told apart.
 */
export const publishedQuestion = z.discriminatedUnion('outcome', [
  z.object({ id: z.string(), outcome: z.literal('added') }),
  z.object({
    id: z.string(),
    outcome: z.literal('updated'),
    changed: z.array(questionField).min(1),
  }),
  z.object({ id: z.string(), outcome: z.literal('unchanged') }),
]);

export type PublishedQuestion = z.infer<typeof publishedQuestion>;

/** One entry per question of the request, in the same order. */
export const publishQuestionsResponse = z.object({
  questions: z.array(publishedQuestion),
});

export type PublishQuestionsResponse = z.infer<typeof publishQuestionsResponse>;

/** Why a publish request was refused: what is wrong, naming each question. */
export const publishQuestionsError = z.object({
  error: z.literal('invalid-questions'),
  issues: z.array(z.string()).min(1),
});

export type PublishQuestionsError = z.infer<typeof publishQuestionsError>;
