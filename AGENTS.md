# AGENTS.md

Booking service ("Календарь звонков"), a simplified Cal.com. The scenario, booking rules and API plan are in README.md.

## Commands

The toolchain is pinned in `mise.toml` (node, pnpm, hk, pitchfork). Run everything through mise:

- `mise run install` runs `pnpm install` and `hk install --mise`. Run it explicitly: `mise install` only triggers it through the `postinstall` hook when it actually installs a tool.
- `mise run check` runs every check: `check:generated` first, then Biome lint, `tsc`, Vitest, build. CI and the pre-push hook run the same command.
- `mise run generate` regenerates `spec/openapi.yaml`, the frontend SDK (`frontend/src/api/`) and backend types (`backend/src/api/schema.gen.ts`) from `spec/main.tsp`. `check:generated` reruns it and fails on any diff or untracked file.
- `mise run lint` and `mise run format` run Biome (check, or apply fixes)
- `mise run typecheck`, `mise run test`, `mise run build`
- one test: `pnpm --filter backend exec vitest run test/smoke.test.ts -t "<name>"` (frontend: `pnpm --filter frontend exec vitest run src/App.test.tsx -t "<name>"`)
- dev servers, in the foreground: `mise run dev:backend` (port 3000), `mise run dev:frontend` (port 5173)
- dev servers, in the background: `mise daemons start backend frontend`, `mise daemons ls`, `mise daemons logs <name>`, `mise daemons stop <name>`

## Layout

- pnpm workspace: `backend/` (Fastify 5, TS run directly via tsx), `frontend/` (Vite, React, Mantine), `spec/` (TypeSpec contract and generators, pinned to TypeScript 6 because `@hey-api/openapi-ts` 0.99 crashes on TypeScript 7; the rest stays on 7)
- `backend/src/app.ts` has `buildApp()`, which tests use through `app.inject()` without opening a port. `server.ts` only calls `listen`.
- The Vite dev server proxies `/api/*` to `http://localhost:3000/*`, with the `/api` prefix stripped.
- The contract `spec/main.tsp` is the source of truth. Never edit generated code by hand: change the contract and run `mise run generate`. The SDK gets its `/api` base URL from `frontend/src/api-config.ts` (hey-api `runtimeConfigPath`).

## Rules

- Commits follow Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`, `ci:`, ...). The hk `commit-msg` hook enforces this.
- An implementation commit references the ticket it works on in its subject, e.g. `feat: book a free slot (#23)`. GitHub turns the number into a link, so the history shows which commit did which ticket.
- Never modify `.github/workflows/hexlet-check.yml`. It is excluded from Biome on purpose.
- Data lives in process memory. A restart resets it.
- Steps in `hk.pkl` call `node_modules/.bin/<tool>`, not `pnpm exec`. `pnpm exec` silently reinstalls dependencies and rewrites `pnpm-lock.yaml` while hk holds the other changes in its stash, and that breaks the commit.
- pnpm 12 blocks dependency build scripts. Allow a new one under `allowBuilds` in `pnpm-workspace.yaml`, or `pnpm install` fails with `ERR_PNPM_IGNORED_BUILDS`.
- Biome also formats Markdown and YAML. After editing docs or workflows, run `mise run format`.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for annatru-blov/ai-for-developers-project-386, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels are used as-is: needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
