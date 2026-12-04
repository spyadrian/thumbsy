import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkQuestionFolder } from './checkQuestionFolder';

const samplesFolder = fileURLToPath(
  new URL('../../../samples/questions', import.meta.url),
);

function validQuestion(id: string) {
  return {
    id,
    wording: 'How many kettles boil in Ashgrove each day in 2025?',
    frame: { place: 'Ashgrove', period: 'A day in 2025' },
    unit: 'kettles',
    trueAnswer: 6000,
    sources: [
      { title: 'Ashgrove census (fictional)', url: 'https://example.org/a' },
    ],
    breakdown: {
      factors: [
        { label: 'Homes', value: 3000, unit: 'homes', operation: 'multiply' },
        { label: 'Boils', value: 2, unit: 'boils', operation: 'multiply' },
      ],
    },
  };
}

let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'thumbsy-questions-'));
});

afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

async function writeQuestion(name: string, content: unknown): Promise<void> {
  await writeFile(
    join(folder, name),
    typeof content === 'string' ? content : JSON.stringify(content),
  );
}

describe('checkQuestionFolder', () => {
  it('accepts the sample questions of this repository', async () => {
    const check = await checkQuestionFolder(samplesFolder);

    expect(check.rejected).toEqual([]);
    expect(check.accepted.map((q) => q.question.id)).toContain(
      'lighthouse-steps',
    );
  });

  it('accepts a valid question file named after its identifier', async () => {
    await writeQuestion(
      'ashgrove-kettles.json',
      validQuestion('ashgrove-kettles'),
    );

    const check = await checkQuestionFolder(folder);

    expect(check.rejected).toEqual([]);
    expect(check.accepted).toEqual([
      {
        file: 'ashgrove-kettles.json',
        question: validQuestion('ashgrove-kettles'),
      },
    ]);
  });

  it('accepts a Breakdown of a single Factor', async () => {
    const question = {
      ...validQuestion('ashgrove-kettles'),
      breakdown: {
        factors: [
          {
            label: 'Kettles boiled each day',
            value: 6000,
            unit: 'kettles',
            operation: 'multiply',
          },
        ],
      },
    };
    await writeQuestion('ashgrove-kettles.json', question);

    const check = await checkQuestionFolder(folder);

    expect(check.rejected).toEqual([]);
    expect(check.accepted).toEqual([
      { file: 'ashgrove-kettles.json', question },
    ]);
  });

  it('ignores files that are not JSON', async () => {
    await writeQuestion('README.md', '# Questions');

    const check = await checkQuestionFolder(folder);

    expect(check).toEqual({ accepted: [], rejected: [] });
  });

  it.each([
    [
      'a Breakdown without a Factor',
      { breakdown: { factors: [] } },
      'breakdown.factors',
    ],
    [
      'six Factors',
      {
        breakdown: {
          factors: Array.from({ length: 6 }, () => ({
            label: 'x',
            value: 1,
            unit: 'u',
            operation: 'multiply',
          })),
        },
      },
      'breakdown.factors',
    ],
    ['no Source', { sources: [] }, 'sources'],
    ['no Frame', { frame: undefined }, 'frame'],
    [
      'a Frame without a period',
      { frame: { place: 'Ashgrove', period: ' ' } },
      'frame.period',
    ],
    ['a True Answer of zero', { trueAnswer: 0 }, 'trueAnswer'],
    ['a decimal True Answer', { trueAnswer: 6000.5 }, 'trueAnswer'],
    ['Factors far from the True Answer', { trueAnswer: 60_000 }, 'True Answer'],
    ['no wording', { wording: '' }, 'wording'],
  ])(
    'rejects a question with %s, naming the file and the reason',
    async (_, change, reason) => {
      await writeQuestion('ashgrove-kettles.json', {
        ...validQuestion('ashgrove-kettles'),
        ...change,
      });

      const check = await checkQuestionFolder(folder);

      expect(check.accepted).toEqual([]);
      expect(check.rejected).toEqual([
        {
          file: 'ashgrove-kettles.json',
          reason: expect.stringContaining(reason) as unknown,
        },
      ]);
    },
  );

  it('rejects a file that is not valid JSON', async () => {
    await writeQuestion('broken.json', '{ "id": ');

    const check = await checkQuestionFolder(folder);

    expect(check.rejected).toEqual([
      {
        file: 'broken.json',
        reason: expect.stringContaining('JSON') as unknown,
      },
    ]);
  });

  it('rejects a file not named after its identifier', async () => {
    await writeQuestion('kettles.json', validQuestion('ashgrove-kettles'));

    const check = await checkQuestionFolder(folder);

    expect(check.rejected).toEqual([
      {
        file: 'kettles.json',
        reason: expect.stringContaining('ashgrove-kettles.json') as unknown,
      },
    ]);
  });

  it('keeps the valid questions when another file is rejected', async () => {
    await writeQuestion(
      'ashgrove-kettles.json',
      validQuestion('ashgrove-kettles'),
    );
    await writeQuestion('broken.json', '{');

    const check = await checkQuestionFolder(folder);

    expect(check.accepted.map((q) => q.file)).toEqual([
      'ashgrove-kettles.json',
    ]);
    expect(check.rejected.map((r) => r.file)).toEqual(['broken.json']);
  });
});
