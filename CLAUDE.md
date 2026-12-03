# CLAUDE.md

## Agent skills

### Issue tracker

Issues live as local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`), recorded as a `Status:` line in each issue file. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Git conventions

- Commit messages follow Conventional Commits: `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`, `style:`, `perf:`, `ci:`, `build:` (optional scope, e.g. `feat(api): ...`).
- Never commit anything confidential: no secrets, tokens, `.env` files, personal emails or other personal data.
- Commits are authored with the GitHub noreply address (`49429806+spyadrian@users.noreply.github.com`), set in this repo's local git config. Do not override it.
- Never commit or push to `main`: it is protected by a ruleset and only accepts squash-merged pull requests.
- Work on a branch named after its type: `feat/...`, `fix/...`, `docs/...`, `chore/...`, `refactor/...`.
- Open a pull request with `gh pr create`; write its body with the `/pr` skill.
- The PR title follows Conventional Commits, since it becomes the squashed commit message on `main`.
- The maintainer reviews and merges pull requests. Agents do not merge them.
