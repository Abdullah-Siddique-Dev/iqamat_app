# Iqamat e Islam

Android app (Expo), API (Express) and PostgreSQL schema. Project rules: `CLAUDE.md`.

## Start on a development PC

Needs Node.js 24 and PostgreSQL 18.

1. `npm ci`
2. Create the database accounts once: `database/bootstrap/roles.sql` (usage is in the file).
3. Create two databases owned by `iqamat_owner`: `iqamat_dev` and `iqamat_test`.
4. Copy `apps/api/.env.example` to `apps/api/.env` and `apps/mobile/.env.example` to `apps/mobile/.env`. Fill both in.
5. `npm run db:migrate`
6. `npm run dev:api`
7. In a second terminal: `npm run dev:mobile`

Emails are not sent yet: the API writes them to `apps/api/.mail`.

The first MD signs up in the app and confirms the email. Then run once: `npm run create-md -w @iqamat/api -- <email>`

## Checks

`npm run lint`, `npm run typecheck`, `npm test`

`npm test` erases and rebuilds the database in `TEST_DATABASE_URL`.
