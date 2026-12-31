# AGENTS.md

Imtihan Manager, an oral exam app for schools, multi-tenant: each facility is one organization. React client and Hono API in one repo, deployed as one container. In production Hono serves both `/api/*` and the built client.

## Structure

What the folders and file names don't show:

- `routeTree.gen.ts` and `src/server/db/auth-schema.ts` are generated; don't edit them.
- Client pages that need a signed-in user go under `src/client/routes/_authed/`, and admin pages under `_authed/_admin/`.
- `src/client/components/ui/` holds our wrappers around ui-sdk, the only place that imports its components.
- `src/server/draws.ts` is the one way to draw, reroll or replace a number, and asks `question-selection.ts`, the one rule for which question, set or number a student gets. `src/server/withdrawal.ts` is the one way to archive or delete single questions and whole sets. Extend them instead of deciding it in a route.
- `src/shared/` is used by both sides: Zod schemas, error codes, scoring.

## Adding a tenant-scoped resource

1. **Table**: in `schema.ts`, add a non-null `organizationId` that references `organization.id` with `onDelete: "cascade"`, and index it. Run `pnpm db:generate` and commit the migration. Never edit a migration that has been applied.
2. **Schemas**: put input schemas in `src/shared/schemas/`. Don't include `organizationId`.
3. **Routes**: copy the shape of `routes/classes.ts`. Apply `requireTenant`, add `requireAdmin` unless examiners need the route, validate every input with `zValidator`, and chain the calls so RPC types are inferred. Mount the file in `createApiRoutes` in `app.ts`.
4. **Scoping**: every query, including updates and deletes by ID, must filter by `c.get("organizationId")`. Never take the organization from the request. Throw `notFound()` for another tenant's row.
5. **Client**: start the query key with `orgKey(organizationId)`, as `classesQuery` does, and write with `useOrgMutation`, which refreshes it. An editor that can hold unsaved edits saves with `useEditSession` instead, which refreshes it too.
6. **Tests**: add an integration test proving that a user in one organization can't read, change or delete another's rows. `tests/integration/tenancy.test.ts` has a list of routes to extend.

## Domain rules

Read `docs/agents/exam-rules.md` before changing, querying or showing questions, question sets, exams, slots, draws, attempts, scores, results or student history, on the server or the client.

- Admins (owner or admin) manage everything. Examiners (member) run created exams and see only the attempts they ran. The server enforces both; the client only hides controls.
- Fields, courses and topics are rows of one table, `places`. Deleting one moves its questions up and never deletes them.
- Archived exams and students are left out of lists and can't start an attempt. Unfinished attempts go on.
- `DELETE` refuses a row with results, or archives it if it's a question. Only an admin deletes results: one attempt that is over with `DELETE /attempts/:id`, all of an exam's that are over with `POST /exams/:id/delete-attempts`, or all of a student's with `POST /students/:id/erase`, for privacy requests.
- Inside a transaction, await queries one at a time.

## Auth

- Sign-up needs a pending invitation: its secret ID and the matching email. Don't weaken this to an email check, because emails aren't verified.
- Google sign-up needs the same invitation, carried in the OAuth state. Google is never linked to an existing account by email alone, only by its signed-in user, because whoever first signed up with that email may be someone else.
- A password reset link gives whoever holds it the whole account. `routes/members.ts` refuses owners, the admin themselves and members of another organization, and joining an organization revokes open links. Keep all of these.
- `requireTenant` rechecks membership on every request, because a session keeps its active organization after the user is removed.
- Organizations are created with `pnpm org:create`, not through the API, and can't be deleted through it either.

## UI

The interface is Turkish; code, database and docs are English. Routes throw `ApiError` with a code from `src/shared/errors.ts`, and `src/client/lib/messages.ts` holds the Turkish text for each.

Read `DESIGN.md` before building or changing UI. It defines the type, spacing, color and component rules, and points to the list of tokens.

Before building UI, follow the `ui-sdk` skill in `.agents/skills/ui-sdk` and read `node_modules/@ui-sdk/react/docs/llms.txt`, then the page for each component you use. Use it through `src/client/components/ui/`, and wrap a missing component there first. Style with Tailwind and the tokens in `docs/agents/design-tokens.md`.

In development, an agent built into the browser can use the app through the bridge in `src/client/lib/agent.ts`, with the signed-in user's access. Production builds leave the bridge out. Keep new UI usable for it:

- Use controls from `components/ui/` with a name.
- Put `data-agent-confirm` with a Turkish sentence on anything that can't be undone or gives someone access. The person is then asked first.
- Put `data-agent-secret` on values that must not be read, like invitation links.
- Extend `tests/e2e/agent.spec.ts` with each new page. `pnpm test:e2e:agent` runs it alone.

## Commits

Write commit messages and pull request titles as [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/): `type(optional scope): description`. A pull request is usually squashed into one commit, and its title becomes the message on `main`. It can be rebased instead when each of its commits is a complete change worth keeping on its own. Then every commit message lands on `main`, so each must follow these rules.

- Types: `feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`.
- Start the description with a lowercase imperative verb and say what changes for the user or developer: `feat: let admins create password reset links`.
- Mark a breaking change with `!` before the colon and a `BREAKING CHANGE:` footer that says what to do about it. It doesn't raise the major version by itself.

## Before finishing

Leave `version` in `package.json` as it is. Only the `deploy-to-prod` skill raises it, when the user releases `main` to production; merging to `main` doesn't deploy.

`pnpm check` must pass. It runs typecheck, lint, the tests, the production build and both browser suites, and needs `pnpm db:up`.

After changing UI, look at the pages on a wide and a narrow screen: `pnpm sample <paths>` takes screenshots with sample data (see "Look at a page" in `README.md`).

When `src/` changed, run the `code-review` skill against `main` before opening the pull request. Its spec is the issue; without one, use what the user asked for and decided, checked against `PRODUCT.md` and `docs/agents/exam-rules.md`. Fix every bug and broken rule it finds, and name in the pull request any other finding you leave.

## Agent skills

Skills live in `.agents/skills`. `.claude/skills` and `.github/skills` only link there, so edit and add them in `.agents/skills`. `impeccable` is its Claude Code version; after updating it, check that the links and that version are still in place.

### Issue tracker

Issues and specs are tracked in GitHub Issues on `Zharvis/imtihan-manager`, using the `gh` CLI. The repo is public, so issues are too. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root, created when first needed. See `docs/agents/domain.md`.
