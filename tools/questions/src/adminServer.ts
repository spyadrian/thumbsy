/** A server's maintainer routes, reached with the admin secret. */
export interface AdminServer {
  send(method: 'GET' | 'POST', path: string, body?: unknown): Promise<Answer>;
}

/** What the server answered: its status and its body, parsed from JSON when it has one. */
export interface Answer {
  ok: boolean;
  status: number;
  statusText: string;
  body: unknown;
}

/** The server named by --server, reached with the ADMIN_SECRET environment variable. */
export function adminServer(
  server: string | undefined,
): AdminServer | undefined {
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

/** Reports an answer the command cannot read, and returns the failing exit status. */
export function reportRefusal(answer: Answer): number {
  console.error(`The server answered ${answer.status} ${answer.statusText}`);
  return 1;
}
