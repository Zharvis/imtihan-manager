# Oral exam app

Teachers prepare oral exams from a question bank, draw random questions for each student, score the answers and see the history. [SPEC.md](./SPEC.md) describes how it works. Built with React, TanStack Router and Query, Hono, Drizzle, Better Auth and Postgres, and deployed as one container. Conventions are in [AGENTS.md](./AGENTS.md).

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

Sign-up is by invitation only. `org:create` creates an organization and its owner; leave out `OWNER_PASSWORD` to give an existing user another organization. Owners and admins invite people on the Members page, as an examiner or an admin, and send them the link themselves, since no email provider is set up.

## Tests

- `pnpm test`: unit and integration tests on in-memory PGlite; needs no services.
- `pnpm test:e2e`: Playwright against the production build. Needs `pnpm db:up`, and recreates a separate `<database>_e2e` database on every run. The first time, run `pnpm exec playwright install chromium`.

## Deploying to Dokploy

1. Create a Postgres database and an application that builds from the `Dockerfile`, with port 3000.
2. Set `DATABASE_URL`, `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` (the public URL). The image sets `NODE_ENV` and `PORT`.
3. Deploy. The container applies pending migrations before it starts.
4. Create the first organization from the container's terminal:

   ```bash
   ORG_NAME="Acme" ORG_SLUG=acme OWNER_EMAIL=you@example.com OWNER_PASSWORD=... node dist/server/create-org.js
   ```
