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

Before the first `npm run test:e2e`, install the browser once with `npx playwright install chromium`.

## Layout

| Workspace           | Role                                                                         |
| ------------------- | ---------------------------------------------------------------------------- |
| `apps/web`          | Web client: React and TypeScript, built to static files                      |
| `apps/server`       | Server: Hono over HTTP, Drizzle on MariaDB                                   |
| `packages/core`     | Pure logic shared by client and server                                       |
| `packages/contract` | Shapes of requests and responses, as Zod schemas shared by client and server |

## Tests

Each layer is tested through its public interface, as high as the layer allows:

- **Core**: unit tests of its exported functions, next to the code (`packages/core/src/*.test.ts`).
- **Server**: requests to its HTTP interface against a real MariaDB that Testcontainers starts for the run (`apps/server/src/*.test.ts`). No database mocks.
- **Web client**: journeys in a real browser with Playwright, against the real server (`apps/web/e2e/`).

Every pull request runs type checking, lint, formatting and all tests in GitHub Actions.
