import {
  drawResponse,
  publishQuestionsError,
  publishQuestionsPath,
  publishQuestionsResponse,
  scheduledDailySet,
  schedulePath,
  scheduleResponse,
  swapError,
  swapPath,
  type PublishedQuestion,
  type ScheduledDailySet,
  type SwapRequest,
} from '@thumbsy/contract';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { checkQuestionFolder, type FolderCheck } from './checkQuestionFolder';

const usage = `Usage:
  npm run questions -- check <folder>
  npm run questions -- publish <folder> --server <url>
  npm run questions -- schedule --server <url>
  npm run questions -- swap <date> <position> [--question <id>] --server <url>

check     checks every question file of the folder against the blocking criteria
publish   checks, stores the valid questions on the server, then draws Daily
          Sets from the unused ones for the dates not scheduled yet
schedule  lists the upcoming Daily Sets and how many days the stock lasts
swap      replaces the question at a position (1 to 3) of a future Daily Set
          with the unused question named, or one drawn at random

publish, schedule and swap need the ADMIN_SECRET environment variable.`;

async function main(argv: string[]): Promise<number> {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      server: { type: 'string' },
      question: { type: 'string' },
      help: { type: 'boolean' },
    },
  });
  const [command, ...rest] = positionals;
  if (values.help) {
    console.log(usage);
    return 0;
  }
  if ((command === 'check' || command === 'publish') && rest.length === 1) {
    return checkOrPublish(command, rest[0]!, values.server);
  }
  if (command === 'schedule' && rest.length === 0) {
    const admin = adminServer(values.server);
    return admin ? listSchedule(admin) : 2;
  }
  if (command === 'swap' && rest.length === 2) {
    const position = Number(rest[1]);
    if (position !== 1 && position !== 2 && position !== 3) {
      console.error('The position is 1, 2 or 3');
      return 2;
    }
    const admin = adminServer(values.server);
    return admin
      ? swap(admin, rest[0]!, { position, questionId: values.question })
      : 2;
  }
  console.error(usage);
  return 2;
}

async function checkOrPublish(
  command: 'check' | 'publish',
  folderArgument: string,
  server: string | undefined,
): Promise<number> {
  // npm runs scripts from the repository root; resolve from where it was called.
  const folder = resolve(process.env.INIT_CWD ?? process.cwd(), folderArgument);

  const check = await checkQuestionFolder(folder);
  reportCheck(check);
  if (check.accepted.length + check.rejected.length === 0) {
    console.error(`No question file (*.json) in ${folder}`);
    return 1;
  }
  if (command === 'check') return check.rejected.length > 0 ? 1 : 0;

  const admin = adminServer(server);
  if (!admin) return 2;
  if (check.accepted.length === 0) return 1;
  const published = await publish(
    admin,
    check.accepted.map((accepted) => accepted.question),
  );
  if (!published) return 1;
  reportPublished(published);
  const drawn = await admin.send('POST', schedulePath);
  if (!drawn.ok) return reportRefusal(drawn);
  reportDrawn(drawResponse.parse(drawn.body).drawn);
  return check.rejected.length > 0 ? 1 : 0;
}

interface AdminServer {
  send(
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
  ): Promise<{
    ok: boolean;
    status: number;
    statusText: string;
    body: unknown;
  }>;
}

/** The server named by --server, reached with the ADMIN_SECRET environment variable. */
function adminServer(server: string | undefined): AdminServer | undefined {
  const secret = process.env.ADMIN_SECRET;
  if (!server || !secret) {
    console.error(
      'This command needs --server <url> and the ADMIN_SECRET environment variable',
    );
    return undefined;
  }
  return {
    async send(method, path, body) {
      const response = await fetch(new URL(path, server), {
        method,
        headers: {
          Authorization: `Bearer ${secret}`,
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return {
        ok: response.ok,
        status: response.status,
        statusText: response.statusText,
        body: await response.json().catch(() => undefined),
      };
    },
  };
}

function reportRefusal(response: {
  status: number;
  statusText: string;
}): number {
  console.error(
    `The server answered ${response.status} ${response.statusText}`,
  );
  return 1;
}

async function listSchedule(admin: AdminServer): Promise<number> {
  const response = await admin.send('GET', schedulePath);
  if (!response.ok) return reportRefusal(response);
  const schedule = scheduleResponse.parse(response.body);
  for (const dailySet of schedule.dailySets) reportDailySet(dailySet);
  console.log(
    `${schedule.daysScheduled} days scheduled ahead, ${schedule.unusedQuestions} unused questions`,
  );
  return 0;
}

async function swap(
  admin: AdminServer,
  date: string,
  request: SwapRequest,
): Promise<number> {
  const response = await admin.send('POST', swapPath(date), request);
  if (response.ok) {
    reportDailySet(scheduledDailySet.parse(response.body));
    return 0;
  }
  const refusal = swapError.safeParse(response.body);
  if (!refusal.success) return reportRefusal(response);
  console.error(`The server refused the swap: ${refusal.data.error}`);
  return 1;
}

function reportDailySet(dailySet: ScheduledDailySet): void {
  const marks = [
    dailySet.editable ? '' : 'begun',
    dailySet.fromArchive ? 'from the archive' : '',
  ].filter(Boolean);
  const note = marks.length > 0 ? ` (${marks.join(', ')})` : '';
  console.log(`${dailySet.date}${note}`);
  dailySet.questions.forEach((question, index) => {
    console.log(`  ${index + 1}. ${question.id}: ${question.wording}`);
  });
}

function reportDrawn(drawn: ScheduledDailySet[]): void {
  for (const dailySet of drawn) reportDailySet(dailySet);
  console.log(`${drawn.length} Daily Sets drawn`);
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
  admin: AdminServer,
  questions: unknown[],
): Promise<PublishedQuestion[] | undefined> {
  const response = await admin.send('POST', publishQuestionsPath, {
    questions,
  });
  if (response.ok)
    return publishQuestionsResponse.parse(response.body).questions;
  const refusal = publishQuestionsError.safeParse(response.body);
  if (!refusal.success) {
    reportRefusal(response);
    return undefined;
  }
  console.error(
    `The server refused the questions:\n  ${refusal.data.issues.join('\n  ')}`,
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
