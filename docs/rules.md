# Rules

Mandatory. Exceptions need explicit owner approval, recorded in `memory.md`.

## 1. Working

- Read existing files before modifying them.
- Never overwrite or remove working functionality without approval.
- Never assume a relationship, column, role or rule. Verify in source or ask.
- Work feature by feature. Never generate the whole app.
- Verify names, commands and environment variables before using them.
- State what was not run or not verified.
- Keep docs current in the same change that alters behaviour.

## 2. Database

- Version-controlled SQL migrations only. No manual changes on shared or production databases.
- Never edit an applied migration. Add a new one.
- No `DROP`, `TRUNCATE`, unfiltered `DELETE`/`UPDATE`, removal of a database folder or volume (`docker compose down -v`) without explicit approval.
- Back up before any production migration; confirm the backup restores.
- Once real users exist: additive changes first; remove only after old app versions are gone.

## 3. Security

- No hardcoded credentials, keys or tokens. No fallback defaults for secrets.
- `.env` is git-ignored; commit `.env.example` with names only.
- Fail startup if a required variable is missing.
- Anything prefixed `EXPO_PUBLIC_` is public. No secrets there.
- Production secrets live in Dokploy. Never print, copy or commit them.
- **The API is the only authorization layer.** Every endpoint calls a policy. Default deny.
- List queries apply the caller's scope in SQL.
- Parameterized SQL only. No string-built queries.
- Argon2id for passwords. Store refresh and email tokens hashed.
- Never select `user_credentials` outside the `auth` module.
- Rate-limit sign-in, sign-up, refresh, verification, reset.
- Never log passwords, tokens, or personal tracker data.
- Errors to clients contain no stack traces or SQL.
- Uploads: type and size allow-list, server-generated object keys, private bucket, short-lived presigned URLs.
- PostgreSQL port is never public.

## 4. Testing

| Level | Covers | Requirement |
|---|---|---|
| Database | Constraints, unique indexes, cascades | Real PostgreSQL, not mocks |
| Policy | Pure permission functions | Every protected action × 11 roles + pending, rejected: allow **and** deny |
| API integration | Status, validation, auth, scoping | Every endpoint, against real PostgreSQL |
| Mobile | Forms, role-based navigation, states | Critical flows |
| Manual | On a real Android device | Before closing a phase |

- A bug fix starts with a failing test.
- Never weaken or skip a test to pass.
- Tools: Vitest and Supertest for the API and database, Jest with `jest-expo` for the app.

## 5. Definition of done

1. Migration applies on an empty database and on the previous state.
2. API endpoint validated, authorized, tested.
3. Mobile screen works against the local API.
4. Permission allow and deny tests pass.
5. Audit entry written where required.
6. Docs updated.

Missing any item means not done.

## 6. Git `[PROPOSED]`

- `main` always deployable. No direct commits.
- Branches: `feat/<phase>-<name>`, `fix/<name>`, `docs/<name>`, `chore/<name>`.
- Conventional Commits: `feat(api): approve sign-up`.
- One feature per PR: scope, migrations, how tested, risks.
- Commit or push only when the owner asks.
- Never force-push `main`. Never commit `.env`, dumps, uploads or keys.

## 7. Deployment

- Path: development PC → CI → staging → production. `[PROPOSED]` for staging.
- Deploy only with explicit approval.
- Order: backup → migrate → deploy API → health check → release mobile.
- Every release has a written rollback step.
- API stays compatible with the oldest supported app version.
