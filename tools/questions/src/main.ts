import {
  publishQuestionsError,
  publishQuestionsPath,
  publishQuestionsResponse,
  type PublishedQuestion,
} from '@thumbsy/contract';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { checkQuestionFolder, type FolderCheck } from './checkQuestionFolder';

const usage = `Usage:
  npm run questions -- check <folder>
  npm run questions -- publish <folder> --server <url>

check    checks every question file of the folder against the blocking criteria
publish  checks, then stores the valid questions on the server; needs the
         ADMIN_SECRET environment variable`;

async function main(argv: string[]): Promise<number> {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { server: { type: 'string' }, help: { type: 'boolean' } },
  });
  const [command, folderArgument] = positionals;
  if (
    values.help ||
    !folderArgument ||
    (command !== 'check' && command !== 'publish')
  ) {
    console.error(usage);
    return values.help ? 0 : 2;
  }
  // npm runs scripts from the repository root; resolve from where it was called.
  const folder = resolve(process.env.INIT_CWD ?? process.cwd(), folderArgument);

  const check = await checkQuestionFolder(folder);
  reportCheck(check);
  if (check.accepted.length + check.rejected.length === 0) {
    console.error(`No question file (*.json) in ${folder}`);
    return 1;
  }
  if (command === 'check') return check.rejected.length > 0 ? 1 : 0;

  const server = values.server;
  const secret = process.env.ADMIN_SECRET;
  if (!server || !secret) {
    console.error(
      'publish needs --server <url> and the ADMIN_SECRET environment variable',
    );
    return 2;
  }
  if (check.accepted.length === 0) return 1;
  const published = await publish(
    server,
    secret,
    check.accepted.map((accepted) => accepted.question),
  );
  if (!published) return 1;
  reportPublished(published);
  return check.rejected.length > 0 ? 1 : 0;
}

function reportCheck(check: FolderCheck): void {
  for (const { file, reason } of check.rejected) {
    console.log(`rejected   ${file}: ${reason}`);
  }
  console.log(
    `${check.accepted.length} valid, ${check.rejected.length} rejected`,
  );
}

async function publish(
  server: string,
  secret: string,
  questions: unknown[],
): Promise<PublishedQuestion[] | undefined> {
  const response = await fetch(new URL(publishQuestionsPath, server), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${secret}`,
    },
    body: JSON.stringify({ questions }),
  });
  const body: unknown = await response.json().catch(() => undefined);
  if (response.ok) return publishQuestionsResponse.parse(body).questions;
  const refusal = publishQuestionsError.safeParse(body);
  console.error(
    refusal.success
      ? `The server refused the questions:\n  ${refusal.data.issues.join('\n  ')}`
      : `The server answered ${response.status} ${response.statusText}`,
  );
  return undefined;
}

function reportPublished(published: PublishedQuestion[]): void {
  for (const question of published) {
    const detail =
      question.outcome === 'updated' ? ` (${question.changed.join(', ')})` : '';
    console.log(`${question.outcome.padEnd(10)} ${question.id}${detail}`);
  }
  const count = (outcome: PublishedQuestion['outcome']) =>
    published.filter((question) => question.outcome === outcome).length;
  console.log(
    `${count('added')} added, ${count('updated')} updated, ${count('unchanged')} unchanged`,
  );
}

process.exitCode = await main(process.argv.slice(2));
