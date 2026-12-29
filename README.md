# sifahi-imtihan

An oral exam app: teachers prepare oral exams from a question bank, draw random questions for each student, score the answers and see the history. [SPEC.md](./SPEC.md) describes how it works. Built with React, TanStack Router and Query, Hono, Drizzle, Better Auth and Postgres, and deployed as one container. Conventions are in [AGENTS.md](./AGENTS.md).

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

## Tests

- `pnpm test`: unit and integration tests on in-memory PGlite; needs no services.
- `pnpm test:e2e`: Playwright against the production build. Needs `pnpm db:up`, and recreates a separate `<database>_e2e` database on every run. The first time, run `pnpm exec playwright install chromium`.
- `pnpm test:e2e:agent`: the test of the browser agent bridge, for local use. The bridge exists only in development, so this leaves a development build in `dist`; run `pnpm build` before `pnpm start`.

CI (`.github/workflows/ci.yml`) runs the first two, lint, typecheck and the Docker build on every pull request and push to `main`.

## Deploying to Dokploy

1. Create a Postgres database and an application that builds from the `Dockerfile`, with port 3000.
2. Set `DATABASE_URL`, `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` (the public URL). The image sets `NODE_ENV` and `PORT`. Optionally set `ERROR_WEBHOOK_URL`, described under [Monitoring](#monitoring).
3. Deploy. The container applies pending migrations before it starts.
4. Create the first organization from the container's terminal:

   ```bash
   ORG_NAME="Acme" ORG_SLUG=acme OWNER_EMAIL=you@example.com OWNER_PASSWORD=... node dist/server/create-org.js
   ```
5. Set up [backups](#backups) and [monitoring](#monitoring) before entering real data.

## Backups

In Dokploy, add an S3 destination on a different provider or machine than the server, then schedule a daily backup on the database's Backups tab and choose how many to keep. The backups hold students' names and results, so keep the bucket private.

A backup counts once it has been restored. Download one now, and again every few months, and run:

```bash
scripts/check-backup.sh backup.sql.gz
```

It restores the file into a throwaway Docker container and prints the row counts and the newest attempt.

Erasing a student doesn't reach into older backups. They're gone once those backups expire, so don't keep backups longer than you need. After restoring one, erase again anyone who was erased since.

## Privacy

[docs/datenschutz.md](./docs/datenschutz.md) is a draft, in German, of what to agree with a school before entering real data.

## Monitoring

- `GET /api/ready` answers 200 when the app and its database work, and 503 when the database doesn't. Point an uptime monitor at it.
- `GET /api/health` leaves the database out. The container's health check uses it.
- `ERROR_WEBHOOK_URL` gets a message for each unexpected server error, at most one every five minutes per kind. It names the route and the error code, without personal data. The details are in the container's log, which can contain personal data.
