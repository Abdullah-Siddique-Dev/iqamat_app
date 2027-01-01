# Architecture

Decided by the owner: stack (`CLAUDE.md` §4), native PostgreSQL design, rules in TypeScript services, Zod, TanStack Query, REST, Google Play launch. Everything marked `[PROPOSED]` still needs approval.

## 1. System

| Component | Runs on | Talks to |
|---|---|---|
| Expo app (Android) | Phone | API over HTTPS; Object Storage through presigned URLs |
| Express API | Docker on OCI VM, managed by Dokploy | PostgreSQL, Object Storage, email |
| PostgreSQL | Docker on the same VM; data on Block Volume | API only |
| Object Storage | OCI | Files and database backups |

## 2. Monorepo

npm workspaces. Folders: `CLAUDE.md` §6.

| Shared through | What |
|---|---|
| `packages/contracts` | Zod schemas, DTO types, enums, permission keys |
| `database/migrations` | The only way the schema changes |

Database row types stay in `apps/api`. Repositories map `snake_case` rows to camelCase DTOs.

## 3. API modules `[PROPOSED]`

```
apps/api/src/
  app.ts  server.ts
  config/env.ts                Zod-checked environment
  db/pool.ts  tx.ts  migrate.ts
  http/                        error handling, CORS, authenticate, requireApproved
  mail/mailer.ts               sending email
  modules/<name>/
    <name>.routes.ts           paths, rate limits, input check, HTTP in and out
    <name>.service.ts          use case, transaction, rules
    <name>.policy.ts           who may do what (pure functions)
    <name>.repository.ts       SQL only
    <name>.test.ts
```

Modules: `auth`, `users`, `cards`, `profiles`, `teams`, `areas`, `events`, `meetings`, `tasks`, `card-tasks`, `trackers`, `attendance`, `stats`, `research`, `opportunities`, `management`, `media`, `files`, `notifications`.

| Layer | Must not |
|---|---|
| Routes | Contain SQL or rules |
| Service | Read `req` or `res` |
| Policy | Query the database |
| Repository | Decide permissions |

A module calls another module through its service.

## 4. Authorization (the only gate)

PostgreSQL holds no permission logic, so a missing check is an open endpoint.

1. `authenticate`: verify the access token; take only the user id from it.
2. Load the actor from the database on every request: status, role, permissions. Phase 4 adds area and departments.
3. `requireApproved`: `pending` and `rejected` reach only their status and sign-out.
4. Service calls the policy with actor and resource. Default deny.
5. List queries filter by scope in SQL, never after fetching.

```ts
type Actor = {            // apps/api/src/modules/users/users.policy.ts
  id: string;
  email: string;
  fullName: string;
  status: 'pending' | 'approved' | 'rejected';
  roleKey: RoleKey | null;
  permissions: PermissionKey[];
  // Phase 4: darsAreaId, memberOf, headOf, traineeOf
};
```

- `GET /me` returns `can`: what the person may do. `GET /users/:id` returns `can` for that one person. The app shows or hides with it; it holds no rules of its own.
- A person the caller may not see is answered with 404, not 403.

Rules to implement: `prd.md` §5. Every protected action has an allow test and a deny test.

## 5. Data access

`withTx(pool, fn)` in `apps/api/src/db/tx.ts`: commit on success, rollback on any error. No other code issues `BEGIN`.

| Case | Required |
|---|---|
| Write that depends on a read (approve, decide, stop timer) | Same transaction, `SELECT ... FOR UPDATE` |
| Headcount limits (DG ≤ 2) | `pg_advisory_xact_lock` before counting |
| Audited action | Audit row in the same transaction |
| Unique index violation | Map to 409; the index is the backstop, not the message |
| Email and push | Send after commit |
| Role change | In the same transaction: head and Trainee places become vacant, department memberships of the person end. Members of a head stay (C15) |

| `pg` behaviour | Rule |
|---|---|
| `bigint`, `count(*)`, `numeric` arrive as strings | Keep ids as strings |
| `date` (OID 1082) is parsed into a local `Date` | Set a type parser that returns the string |
| Session time zone | Set explicitly |

- Parameterized queries only.
- Migration tool: `node-pg-migrate` with files `NNNN_name.sql`; all new files run in one transaction.
- Reference data (roles, cards, first departments) is a migration, because the app cannot run without it.
- Each phase adds its own migrations (`database.md` §2). Forward-only in production.
- PostgreSQL 18 everywhere: development PC, CI, server.
- Time zone rule `[PROPOSED]`: tracker days and Dars dates use `Asia/Karachi`.

## 6. Authentication

| Item | Value `[PROPOSED]` |
|---|---|
| Password | Argon2id, minimum `m=19456 KiB, t=2, p=1` (OWASP) |
| Access token | JWT, 15 min, claims `sub`, `sid`. No role |
| Refresh token | JWT, 30 days, rotated on each use, stored hashed; reuse revokes the family |
| Mobile storage | `expo-secure-store` |
| Password length | 10 to 128 characters |
| Codes by email | 8 characters, single use, newest only, one a minute, stored as HMAC. Confirmation 60 min, reset 30 min |
| Rate limits | Password or code guesses: 10 per 15 min per email and address, 50 per email. Emails: 5 per hour per email. Counted in memory: one API process only |
| First MD | `npm run create-md -w @iqamat/api -- <email>`, after that person signed up and confirmed the email. Works once |

Flow: sign up → confirm email → `pending` → MD approves → access.

- Sign-up, new code and reset answer the same for known and unknown emails.
- Confirming needs the code **and** the password, so nobody can prepare an account for another person's email.
- A new sign-up replaces an unconfirmed one. A confirmed account is never changed by sign-up.
- Each request checks that the session is still live: sign-out and password reset work at once. Reset ends all sessions.
- Real email waits for Q7. Until then `MAIL_TRANSPORT=file` writes emails to `apps/api/.mail`; the API refuses it in production.

| Endpoint | Access |
|---|---|
| `GET /api/v1/auth/card-options` | Open |
| `POST /api/v1/auth/sign-up`, `/verify-email`, `/verify-email/resend`, `/sign-in`, `/refresh`, `/sign-out`, `/password-reset`, `/password-reset/confirm` | Open, rate limited |
| `GET /api/v1/me` | Signed in, any status |
| Everything else | Approved, plus its own policy |

## 7. REST API `[PROPOSED]` conventions

- Base `/api/v1`. Plural kebab-case resources. Verbs only for state changes.
- Success `{ "data": ... }`. Error `{ "error": { "code", "message", "details" } }`.
- Lists: `{ "data": [], "meta": { "nextCursor": null } }`, default 30, max 100.
- Status: 200, 201, 202, 204, 400, 401, 403, 404, 409, 422, 429, 500.
- Form errors: `details[].message` is a key (`gmail_only`); the app holds the text.
- Timestamps ISO-8601 UTC; calendar days `YYYY-MM-DD`.
- `/healthz` (process), `/readyz` (database).

| Endpoint example |
|---|
| `POST /api/v1/users/:userId/approve` |
| `PUT /api/v1/users/:userId/role` |
| `POST /api/v1/card-change-requests` |
| `POST /api/v1/role-change-requests/:id/decision` |
| `POST /api/v1/events/:eventId/registration` |
| `POST /api/v1/tasks/:taskId/submission` |
| `PUT /api/v1/trackers/quran/:day` |

Mobile: server data only through TanStack Query. Request and response types come from `packages/contracts`.

## 8. Files `[PROPOSED]`

1. App asks the API for an upload. API checks permission, type and size, creates a `files` row, returns a short-lived presigned URL.
2. App uploads directly to the private bucket.
3. App confirms; API sets `uploaded_at`.

S3 compatibility endpoint: `https://<namespace>.compat.objectstorage.<region>.oraclecloud.com`, path-style, Customer Secret Keys. Verify presigning with the chosen SDK in Phase 1.

## 9. Deployment `[PROPOSED]`

- Development PC: portable PostgreSQL 18 in `../pgsql`, reachable from this PC only. No Docker.
- Online testing: Neon. Migrations need its direct host, not the `-pooler` one. Never real member data.
- CI: GitHub Actions runs the tests against PostgreSQL 18 and builds the Docker image. Docker errors first show up here.
- Server: Compose services `api`, `postgres`, one-off `migrate`; Dokploy provides TLS.
- PostgreSQL port not published. Open 80 and 443 only; restrict SSH and the Dokploy dashboard, in both OCI security rules and the host firewall.
- Nightly `pg_dump` to a separate bucket, with retention and a tested restore.
- Image architecture must match the VM shape (Q16).
- App: EAS Build; APK for testers, AAB for Google Play.
- One VM is a single point of failure: backups are mandatory.

## 10. What carries over from `schema.sql`

| Carried | Changed |
|---|---|
| Entities and value sets | `auth.users` + `profiles` → `users` + `user_credentials` |
| Role and permission rules | Database functions → services and policies |
| Constraints and unique indexes | RLS, `anon`, `authenticated` removed |
| Audit actions | Meeting ↔ request circular reference removed |
| Name snapshots on authored records | Stored attendance totals → computed |
| | `supervisor_id` → `departments` + `department_members` |

Where old behaviour and the PDF differ: `prd.md` §7.
