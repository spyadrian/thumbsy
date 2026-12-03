import { questionFile, type QuestionFile } from '@thumbsy/contract';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface AcceptedQuestion {
  file: string;
  question: QuestionFile;
}

export interface RejectedFile {
  file: string;
  reason: string;
}

export interface FolderCheck {
  accepted: AcceptedQuestion[];
  rejected: RejectedFile[];
}

/**
 * Checks every `.json` file of a folder against the question file format and
 * the blocking criteria. A file must be named after its question's
 * identifier, which also keeps identifiers unique within the folder.
 */
export async function checkQuestionFolder(
  folder: string,
): Promise<FolderCheck> {
  const files = (await readdir(folder, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => entry.name)
    .sort();
  const check: FolderCheck = { accepted: [], rejected: [] };
  for (const file of files) {
    const outcome = checkQuestionText(
      file,
      await readFile(join(folder, file), 'utf8'),
    );
    if ('reason' in outcome) check.rejected.push(outcome);
    else check.accepted.push(outcome);
  }
  return check;
}

function checkQuestionText(
  file: string,
  text: string,
): AcceptedQuestion | RejectedFile {
  let content: unknown;
  try {
    content = JSON.parse(text);
  } catch (error) {
    return {
      file,
      reason: `not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
  const parsed = questionFile.safeParse(content);
  if (!parsed.success) {
    return {
      file,
      reason: parsed.error.issues
        .map((issue) =>
          issue.path.length > 0
            ? `${issue.path.join('.')}: ${issue.message}`
            : issue.message,
        )
        .join('; '),
    };
  }
  const expectedName = `${parsed.data.id}.json`;
  if (file !== expectedName) {
    return { file, reason: `must be named ${expectedName}, after its id` };
  }
  return { file, question: parsed.data };
}
