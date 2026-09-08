# Contributing to mail-marketing

Thanks for your interest in improving **mail-marketing** — an open-source,
self-hosted email-marketing sender. Contributions of all kinds are welcome.

## 1. Welcome / Code of Conduct

By participating you agree to abide by our [Code of Conduct](./CODE_OF_CONDUCT.md)
(Contributor Covenant).

## 2. Ways to contribute

- **Bugs** — open an issue with reproduction steps and your environment.
- **Features** — open a discussion/issue first so we can align on scope.
- **Docs** — fixes and clarifications to the README, this guide, or `docs/`.
- **Translations** — UI strings and docs.

## 3. Dev setup

See the [Local development](./README.md#local-development-without-docker) section
of the README. In short:

- Node **≥ 20**.
- `npm install`
- Run a local Postgres (or `docker compose up db`).
- Copy `cp .env.example .env` and set `DATABASE_URL`, `SESSION_SECRET`, SMTP vars.
- `npm run migrate` — apply DB migrations.
- `npm run seed` — create the first admin + SMTP row.
- `npm run dev` — start the app on http://localhost:3000.

## 4. Project layout

- `src/app/(admin)/**` — authenticated admin panel screens (App Router).
- `src/app/(public)/**` — public token-authed pages (unsubscribe).
- `src/app/t/**` — tracking endpoints (open pixel, click redirect).
- `src/app/api/**` — route handlers (health, CSV import, campaign send/queue control).
- `src/components/ui/**` — shared UI components (design tokens from `docs/tokens.css`).
- `src/lib/**` — `db` (Prisma client), `auth` (sessions), `mailer` (nodemailer),
  `queue` (send worker), `env`, `enums`.
- `prisma/` — `schema.prisma` (the data contract) + `migrations/`.
- `docs/` — the locked product/data contract and design tokens.

## 5. Branching & commits

- Branch from `main`.
- Follow [Conventional Commits](https://www.conventionalcommits.org/)
  (`feat:`, `fix:`, `docs:`, `chore:`, ...).
- One logical change per PR.

## 6. Tests & linting

Before opening a PR, make sure these pass:

```bash
npm test
npm run lint
npm run typecheck
```

## 7. Migrations

- **Never edit a shipped migration.** Add a new one:
  ```bash
  npm run migrate:dev -- --name your_change
  ```
- `prisma/schema.prisma` and `package.json` are owned by the schema maintainer;
  coordinate before changing either. Enum values are TEXT + CHECK constraints —
  see `docs/CONTRACT-SUMMARY.md`.

## 8. Pull-request checklist

- [ ] Clear description + linked issue.
- [ ] Tests added/updated and passing.
- [ ] Docs updated where relevant.
- [ ] `.env.example` updated if you added an env var.

## 9. Reporting security issues

Please **do not** open a public issue for security vulnerabilities. Disclose them
privately to the maintainers (see the security contact in the README). We will
respond as quickly as possible.

## 10. License of contributions

By contributing, you agree that your contributions are licensed under the
project's [MIT License](./LICENSE).
