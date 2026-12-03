import { questionFile, type QuestionFile } from '@thumbsy/contract';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Database } from './database';
import { publishQuestions } from './publishQuestions';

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

/** Stores the sample questions as a publish would, updating those already stored. */
export async function loadSampleQuestions(db: Database): Promise<void> {
  await publishQuestions(db, await readSampleQuestions());
}
