import { questionFile, type QuestionFile } from '@thumbsy/contract';
import { sql } from 'drizzle-orm';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Database } from './database';
import { questions } from './schema';

/** The fictional questions committed in this repository, for development and tests. */
const sampleQuestionsFolder = fileURLToPath(
  new URL('../../../samples/questions', import.meta.url),
);

async function readSampleQuestions(): Promise<QuestionFile[]> {
  const names = (await readdir(sampleQuestionsFolder))
    .filter((name) => name.endsWith('.json'))
    .sort();
  return Promise.all(
    names.map(async (name) => {
      const text = await readFile(`${sampleQuestionsFolder}/${name}`, 'utf8');
      const parsed = questionFile.safeParse(JSON.parse(text));
      if (!parsed.success) {
        throw new Error(
          `Sample question ${name} is invalid: ${parsed.error.message}`,
        );
      }
      return parsed.data;
    }),
  );
}

/** Stores the sample questions, updating those already stored. */
export async function loadSampleQuestions(db: Database): Promise<void> {
  const samples = await readSampleQuestions();
  if (samples.length === 0) return;
  await db
    .insert(questions)
    .values(samples)
    .onDuplicateKeyUpdate({
      set: {
        wording: sql`VALUES(${questions.wording})`,
        unit: sql`VALUES(${questions.unit})`,
        trueAnswer: sql`VALUES(${questions.trueAnswer})`,
        sources: sql`VALUES(${questions.sources})`,
        breakdown: sql`VALUES(${questions.breakdown})`,
      },
    });
}
