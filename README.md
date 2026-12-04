# Thumbsy

A free daily estimation quiz on the web. Each day brings three Estimation Questions: the Player estimates a quantity, then sees how far off they were and one way to reason towards the answer. The vocabulary is defined in [GLOSSARY.md](GLOSSARY.md) and the decisions in [docs/adr](docs/adr).

## Requirements

- Node.js 24 or later
- Docker with Docker Compose

## Getting started

```sh
npm install
npm run dev
```

`npm run dev` starts MariaDB in Docker, then the server and the web client, both reloading on change. Open http://localhost:5173.

On start-up the server applies the database migrations and, outside production, loads the fictional sample questions from `samples/questions/`. This repository only ever holds fictional questions: real ones live in a separate private repository.

## Commands

| Command                | What it does                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------- |
| `npm run dev`          | Starts MariaDB, the server (port 3000) and the web client (port 5173) with hot reload |
| `npm run db:stop`      | Stops the local MariaDB container; its data is kept in a Docker volume                |
| `npm run typecheck`    | Checks the types of every workspace                                                   |
| `npm run lint`         | Lints the whole repository                                                            |
| `npm run format`       | Formats the whole repository with Prettier                                            |
| `npm run format:check` | Checks the formatting without writing                                                 |
| `npm test`             | Runs the core unit tests and the server tests against a throwaway MariaDB container   |
| `npm run test:e2e`     | Runs the browser journeys against the real server and the local MariaDB               |
| `npm run questions`    | Checks or publishes question files and manages the schedule, see below                |

After changing the database schema in `apps/server/src/schema.ts`, generate the SQL migration with `npm run db:generate -w @thumbsy/server` and commit the files it writes to `apps/server/migrations/`.

Before the first `npm run test:e2e`, install the browser once with `npx playwright install chromium`.

## Question files

Each Estimation Question is one JSON file named after its `id`, such as `samples/questions/lighthouse-steps.json`. The format is the `questionFile` schema in `packages/contract/src/question.ts`:

| Field        | What it holds                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------- |
| `id`         | A lowercase slug, also the file name                                                              |
| `wording`    | The question as the Player reads it, stating its unit, place and period                           |
| `frame`      | The `place` and `period` that, with the unit, make the question unambiguous                       |
| `unit`       | The unit of the answer, metric or an informal unit naming a precise object                        |
| `trueAnswer` | An integer of at least 1                                                                          |
| `sources`    | At least one `{ title, url }` the True Answer comes from                                          |
| `breakdown`  | 1 to 5 `factors` (`label`, `value`, `unit`, `operation`), and the `dimension` of an informal unit |

A file breaking a blocking criterion is rejected, with its name and the reason. Besides the shape above, the Factors combined in order must land within 1.5 times of the True Answer.

Check a folder without publishing, for instance in a pull request check of the private question repository:

```sh
npm run questions -- check path/to/questions
```

Publish a folder to a server: the command checks every file, sends the valid ones and reports each question as added, updated (with the fields that changed) or unchanged, and each rejected file. Publishing the same question twice stores it once. It exits with a non-zero status when a file is rejected.

```sh
ADMIN_SECRET=... npm run questions -- publish path/to/questions --server http://localhost:3000
```

After publishing, the command asks the server to draw Daily Sets: every date not scheduled yet, from the oldest date still today somewhere on Earth onwards, gets three questions no Daily Set uses yet, at random, as far ahead as they last. A scheduled Daily Set never changes by itself, and a question is drawn only once. The server also draws when it starts.

## Schedule of Daily Sets

List the upcoming Daily Sets, the Days Ahead (how many dates after those already started somewhere have one) and the Stock of Unused Questions:

```sh
ADMIN_SECRET=... npm run questions -- schedule --server http://localhost:3000
```

Swap the question at a position (1 to 3) of a Daily Set whose date has not started anywhere yet, for an unused question named with `--question`, or one drawn at random without it. The question swapped out is unused again, so a later draw can pick it: correct its file if it was wrong.

```sh
ADMIN_SECRET=... npm run questions -- swap 2027-01-15 2 --question some-question-id --server http://localhost:3000
```

Locally, `npm run dev` keeps scheduling the same three sample questions on every date, so that development and the browser journeys always play the same Daily Set; the draw only uses the questions those leave unused.

The server only accepts maintainer requests with the secret it was started with, from its `ADMIN_SECRET` environment variable: start it locally with `ADMIN_SECRET=... npm run dev`. Without the variable, the maintainer routes refuse every request. Never commit the secret.

## Layout

| Workspace           | Role                                                                          |
| ------------------- | ----------------------------------------------------------------------------- |
| `apps/web`          | Web client: React and TypeScript, built to static files                       |
| `apps/server`       | Server: Hono over HTTP, Drizzle on MariaDB                                    |
| `packages/core`     | Pure logic shared by client and server                                        |
| `packages/contract` | Shapes of requests and responses, as Zod schemas shared by client and server  |
| `tools/questions`   | The command that checks and publishes question files and manages the schedule |
| `samples/questions` | Fictional sample questions, one JSON file each, for development and tests     |

## Tests

Each layer is tested through its public interface, as high as the layer allows:

- **Core**: unit tests of its exported functions, next to the code (`packages/core/src/*.test.ts`).
- **Server**: requests to its HTTP interface against a real MariaDB that Testcontainers starts for the run (`apps/server/src/*.test.ts`). No database mocks.
- **Web client**: journeys in a real browser with Playwright, against the real server (`apps/web/e2e/`).

Every pull request runs type checking, lint, formatting and all tests in GitHub Actions.
