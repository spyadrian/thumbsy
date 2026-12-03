import {
  adminError,
  publishQuestionsError,
  publishQuestionsPath,
  publishQuestionsResponse,
  type QuestionFile,
} from '@thumbsy/contract';
import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { createApp } from './app';
import { connectDatabase } from './database';

const adminSecret = 'test-admin-secret';
const { db, close } = connectDatabase(inject('databaseUrl'));
const app = createApp({ db, adminSecret });

afterAll(close);

function publish(
  body: unknown,
  authorization: string | null = `Bearer ${adminSecret}`,
): Promise<Response> | Response {
  return app.request(publishQuestionsPath, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(authorization === null ? {} : { Authorization: authorization }),
    },
    body: JSON.stringify(body),
  });
}

/** A valid question under an identifier no other test uses. */
function newQuestion(): QuestionFile {
  return {
    id: `test-${randomUUID()}`,
    wording: 'How many kettles boil in Ashgrove each day in 2025?',
    frame: { place: 'in Ashgrove', period: 'each day in 2025' },
    unit: 'kettles',
    trueAnswer: 6000,
    sources: [
      { title: 'Ashgrove census (fictional)', url: 'https://example.org/a' },
    ],
    breakdown: {
      factors: [
        { label: 'Homes', value: 3000, unit: 'homes', operation: 'multiply' },
        {
          label: 'Boils per home',
          value: 2,
          unit: 'boils',
          operation: 'multiply',
        },
      ],
    },
  };
}

async function publishedOutcomes(response: Response) {
  expect(response.status).toBe(200);
  return publishQuestionsResponse.parse(await response.json()).questions;
}

describe('POST published questions', () => {
  it('refuses a request without the admin secret', async () => {
    const response = await publish({ questions: [newQuestion()] }, null);

    expect(response.status).toBe(401);
    expect(adminError.parse(await response.json()).error).toBe('unauthorized');
  });

  it('refuses a request with a wrong admin secret', async () => {
    const response = await publish(
      { questions: [newQuestion()] },
      'Bearer not-the-secret',
    );

    expect(response.status).toBe(401);
  });

  it('refuses every request when the server has no admin secret', async () => {
    const closed = createApp({ db });
    const response = await closed.request(publishQuestionsPath, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ',
      },
      body: JSON.stringify({ questions: [newQuestion()] }),
    });

    expect(response.status).toBe(401);
  });

  it('adds a new question', async () => {
    const question = newQuestion();

    expect(
      await publishedOutcomes(await publish({ questions: [question] })),
    ).toEqual([{ id: question.id, outcome: 'added' }]);
  });

  it('does not duplicate a question published twice', async () => {
    const question = newQuestion();
    await publish({ questions: [question] });

    const outcomes = await publishedOutcomes(
      await publish({ questions: [question] }),
    );

    expect(outcomes).toEqual([{ id: question.id, outcome: 'unchanged' }]);
  });

  it('updates a published question and names what changed', async () => {
    const question = newQuestion();
    await publish({ questions: [question] });

    const corrected: QuestionFile = {
      ...question,
      trueAnswer: 9000,
      breakdown: {
        factors: [
          ...question.breakdown.factors.slice(0, 1),
          { label: 'Boils', value: 3, unit: 'boils', operation: 'multiply' },
        ],
      },
    };
    const outcomes = await publishedOutcomes(
      await publish({ questions: [corrected] }),
    );

    expect(outcomes).toEqual([
      {
        id: question.id,
        outcome: 'updated',
        changed: ['trueAnswer', 'breakdown'],
      },
    ]);
    expect(
      await publishedOutcomes(await publish({ questions: [corrected] })),
    ).toEqual([{ id: question.id, outcome: 'unchanged' }]);
  });

  it('reports each question of a mixed request in order', async () => {
    const stored = newQuestion();
    await publish({ questions: [stored] });
    const fresh = newQuestion();

    expect(
      await publishedOutcomes(await publish({ questions: [fresh, stored] })),
    ).toEqual([
      { id: fresh.id, outcome: 'added' },
      { id: stored.id, outcome: 'unchanged' },
    ]);
  });

  it('refuses the same identifier twice in one request', async () => {
    const question = newQuestion();

    const response = await publish({ questions: [question, question] });

    expect(response.status).toBe(400);
  });

  it('refuses a question that breaks a blocking criterion and stores none', async () => {
    const valid = newQuestion();
    const offTarget = { ...newQuestion(), trueAnswer: 60_000 };

    const response = await publish({ questions: [valid, offTarget] });

    expect(response.status).toBe(400);
    const error = publishQuestionsError.parse(await response.json());
    expect(error.error).toBe('invalid-questions');
    expect(error.issues.join('\n')).toContain('True Answer');
    expect(
      await publishedOutcomes(await publish({ questions: [valid] })),
    ).toEqual([{ id: valid.id, outcome: 'added' }]);
  });

  it('accepts the sample questions as already published', async () => {
    const folder = new URL('../../../samples/questions/', import.meta.url);
    const names = (await readdir(folder)).filter((n) => n.endsWith('.json'));
    const samples = await Promise.all(
      names.map(
        async (name) =>
          JSON.parse(await readFile(new URL(name, folder), 'utf8')) as unknown,
      ),
    );

    const outcomes = await publishedOutcomes(
      await publish({ questions: samples }),
    );

    expect(outcomes.map((o) => o.outcome)).toEqual(
      names.map(() => 'unchanged'),
    );
  });
});
