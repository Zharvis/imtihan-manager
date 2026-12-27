# template-project

## Local development

```bash
cp .env.example .env    # then set BETTER_AUTH_SECRET
pnpm install
pnpm db:up              # Postgres in Docker
pnpm db:migrate
pnpm dev                # http://localhost:5173
```

After changing `src/server/db/schema.ts`, run `pnpm db:generate` and `pnpm db:migrate`.

Tests: `pnpm test` (in-memory PGlite) and `pnpm test:e2e` (uses the local database).

## Production

```bash
pnpm build
pnpm db:migrate:prod
pnpm start
```

Set the variables from `.env.example` in the host environment, with `BETTER_AUTH_URL` as the public URL.

## Vite template notes

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

### React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

### Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
