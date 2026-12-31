# Imtihan Manager

An oral exam app: teachers prepare oral exams from a question bank, draw random questions for each student, score the answers and see the history. Built with React, TanStack Router and Query, Hono, Drizzle, Better Auth and Postgres, and deployed as one container. Conventions are in [AGENTS.md](./AGENTS.md).

## Local development

```bash
cp .env.example .env    # then set BETTER_AUTH_SECRET
pnpm install
pnpm db:up              # Postgres in Docker
pnpm db:migrate
pnpm db:seed            # sample school with test logins, printed at the end
pnpm dev                # http://localhost:5173
```

`pnpm db:seed` only runs against a local database, and stops if the sample school already has data. `pnpm db:seed --reset` deletes that school's classes, questions, exams and results and fills it again; other organizations aren't touched. For an empty organization of your own, use `pnpm org:create` as shown under [Deploying](#deploying-to-dokploy).

After changing `src/server/db/schema.ts`, run `pnpm db:generate` and `pnpm db:migrate`.

## Users and organizations

Sign-up is by invitation only. `org:create` creates an organization and its owner; leave out `OWNER_PASSWORD` to give an existing user another organization. Owners and admins invite people on the Members page, as an examiner or an admin, and send them the link themselves, since no email provider is set up. They also change roles and remove people there.

Someone who forgets their password asks an admin, who creates a reset link on the Members page and sends it to them. It works once, for 24 hours, and signs the person out everywhere else. The page refuses owners and people who belong to another organization too, because the link gives access to the whole account. For them, run this in the container's terminal (locally, `pnpm password:reset`) and send them the link it prints:

```bash
USER_EMAIL=person@example.com node dist/server/reset-password.js
```

### Google sign-in

Optional, and off until both variables are set. In the [Google Cloud console](https://console.cloud.google.com/auth/clients), create an OAuth client of type "Web application" with this redirect URI, then set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`:

- Production: `<BETTER_AUTH_URL>/api/auth/callback/google`
- Local development: `http://localhost:5173/api/auth/callback/google`

Under Branding, enter `<BETTER_AUTH_URL>/privacy` and `<BETTER_AUTH_URL>/terms` as the privacy policy and terms of service. Set `OPERATOR_NAME` and `OPERATOR_EMAIL` first, because those pages show them as the contact.

Also publish the app under Audience there, because in testing only the test users you list can sign in. It asks for name and email only.

New people still need an invitation, sent to the address of their Google account. Someone who already has a password signs in with it once and connects Google on the Settings page; the addresses must match.

## Tests

- `pnpm test`: unit and integration tests on in-memory PGlite; needs no services.
- `pnpm test:e2e`: Playwright against the production build. Needs `pnpm db:up`, and recreates a separate `<database>_e2e` database on every run. The first time, run `pnpm exec playwright install chromium`.
- `pnpm test:e2e:agent`: the test of the browser agent bridge, which exists only in development builds.
- `pnpm check`: all three, lint and typecheck, with independent parts at the same time.

`disabled-controls.spec.ts` serves a page of its own with Vite, on the first free port from 5300, because no page of the app has every control. List a new control from `components/ui/` in `tests/e2e/disabled-controls/main.tsx`.

Each Playwright suite has its own build, port and database, so both can run at once. They use ports 3100 and 3101; `E2E_PORT` moves them to that port and the next one. To test in two worktrees at once, set it in one worktree's `.env`, for example to 3110.

CI (`.github/workflows/ci.yml`) runs the same checks and the Docker build on every pull request and push to `main`. It repeats a failed browser test to record a trace, but a test that passes only then still fails the run.

## Look at a page

`pnpm sample` runs the app at http://localhost:5208 on a throwaway database with the sample data of `pnpm db:seed`, and deletes that database when it stops. Your development database isn't touched. Given paths, it takes screenshots as the admin instead and says which pages scroll sideways:

```bash
pnpm sample / /exams/:draft /classes/:id --width 1280,390 --theme light,dark
```

`:id` stands for the first row of that list, and a status like `:draft` or `:created` for the first row that has it. To see what only a click shows, like an open menu or a flipped switch, name the control with `--click`. Repeat it to click several in order:

```bash
pnpm sample /exams/:draft --click "En düşük puan uygula" --click "Diğer soru türleri 1. bölüm"
```

The clicks run again for every path, width and theme, on the same database. What they save adds up, so take pictures of those one at a time.

The images go to `test-results/sample`, or to `--out`. If `pnpm sample` is already running, the screenshots come from it and show its code and what you did there, even if it runs in another worktree.

## Deploying to Dokploy

1. Create a Postgres database and an application that builds from the `Dockerfile`, with port 3000. Set it to deploy when a tag is pushed, not on every push to `main`.
2. Set `DATABASE_URL`, `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` (the public URL). The image sets `NODE_ENV` and `PORT`. Set `OPERATOR_NAME` and `OPERATOR_EMAIL`, the contact on the public privacy and terms pages. Optionally set `ERROR_WEBHOOK_URL`, described under [Monitoring](#monitoring), and the two variables for [Google sign-in](#google-sign-in).
3. Deploy. The container applies pending migrations before it starts.
4. Create the first organization from the container's terminal:

   ```bash
   ORG_NAME="Acme" ORG_SLUG=acme OWNER_EMAIL=you@example.com OWNER_PASSWORD=... node dist/server/create-org.js
   ```
5. Set up [backups](#backups) and [monitoring](#monitoring) before entering real data.

To release what is on `main`, run the `/deploy-to-prod` skill in your coding agent. It raises the version from what changed since the last tag, then pushes a tag like `v1.10.1`, which Dokploy deploys. The app's footer shows the version.

## Backups

In Dokploy, add an S3 destination on a different provider or machine than the server, then schedule a daily backup on the database's Backups tab and choose how many to keep. The backups hold students' names and results, so keep the bucket private.

A backup counts once it has been restored. Download one now, and again every few months, and run:

```bash
scripts/check-backup.sh backup.sql.gz
```

It restores the file into a throwaway Docker container and prints the row counts and the newest attempt.

Erasing a student doesn't reach into older backups. They're gone once those backups expire, so don't keep backups longer than you need. After restoring one, erase or delete again every student and result that was removed since.

## Privacy

[docs/datenschutz.md](./docs/datenschutz.md) is a draft, in German, of what to agree with a school before entering real data. The app's own privacy policy and terms are at `/privacy` and `/terms`; have them checked, and keep them in line with that agreement.

## Monitoring

- `GET /api/ready` answers 200 when the app and its database work, and 503 when the database doesn't. Point an uptime monitor at it.
- `GET /api/health` leaves the database out. The container's health check uses it.
- `ERROR_WEBHOOK_URL` gets a message for each unexpected server error, at most one every five minutes per kind. It names the route and the error code, without personal data. The details are in the container's log, which can contain personal data.
