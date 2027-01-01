# CLAUDE.md: Iqamat e Islam

Instruction manual for Claude Code sessions. Read it fully before any action.

@docs/rules.md
@docs/memory.md

## 1. Documents

| File | Holds | Read when |
|---|---|---|
| `CLAUDE.md` | Overview, stack, conventions, index | Always (auto) |
| `docs/rules.md` | Working, security, git, testing, deployment rules | Always (imported) |
| `docs/memory.md` | State, decisions, open questions | Always (imported) |
| `docs/prd.md` | Requirements with IDs, permissions, points to confirm | Before any feature |
| `docs/architecture.md` | System, API, authorization, auth, deployment | Before any code |
| `docs/database.md` | PostgreSQL schema | Before any SQL or repository |
| `docs/phases.md` | Roadmap, dependencies, exit criteria | Before starting or closing work |
| `docs/design.md` | UI tokens, navigation, screens | Before any screen |
| `AGENTS.md` | Entry point for other agents | Non-Claude agents |

## 2. Status labels

| Label | Meaning |
|---|---|
| `[PROPOSED]` | Recommendation, not approved |
| `[CONFIRM]`, `[Qn]` | Needs the owner's answer (`memory.md` §3) |
| `Cn` | Point to confirm in `prd.md` §7 |

Never turn either into fact. Ask first.

## 3. Project

- App for a Dars-e-Quran / Islamic student association: members, roles, Dars areas, events, meetings, tasks, card tasks, research, personal progress.
- New build from scratch. English first, Urdu later. Launch on Google Play.
- Every person has a **managerial role** (11: the PDF's 10 plus `department_head`; permissions) and a **card** (16: Metal/Silver/Gold/Diamond × A–D). The card affects Management Tasks only, never screen access.
- Nothing opens without admin approval. MD is the admin; only MD deletes users or data.

### Sources and precedence

| # | Source | Authority |
|---|---|---|
| 1 | Owner's explicit instruction | Highest |
| 2 | Stack in §4 | Technology |
| 3 | `IQAMTEISLAM App Final Requirements Document.pdf` | What to build |
| 4 | `docs/reference/schema.sql` | Concept reference only |
| 5 | `docs/reference/plan.md` | History only |

The PHP website (`../iqamat/`) is out of scope: do not read, use or modify it. The earlier Expo + Supabase app is not reused.

## 4. Stack (decided)

| Layer | Choice |
|---|---|
| Mobile | React Native, Expo, TypeScript, Expo Router, TanStack Query |
| Backend | Node.js, Express.js, TypeScript |
| API | REST |
| Validation | Zod |
| Database | PostgreSQL 18, `pg` (node-postgres), SQL migrations |
| Auth | JWT access + refresh tokens, Argon2id |
| Files | Oracle Cloud Object Storage (S3-compatible API) |
| Infra | OCI VM + Block Volume (backend and production database) |
| Online test database | Neon, for the time being. Test data only |
| Deploy | Docker, Docker Compose, Dokploy |
| VCS | Git, GitHub |

**Not used:** Supabase, any ORM, RLS, stored business logic.

Flow: local PostgreSQL 18 without Docker → GitHub Actions (tests, Docker image) → OCI through Dokploy.

## 5. Architecture

```
apps/mobile ──HTTPS/JSON──> apps/api ──pg──> PostgreSQL (OCI Block Volume)
      │                        │
      │ presigned URL          └──S3 API──> OCI Object Storage
      └──────────────────────────────────────────┘
packages/contracts: Zod schemas and types shared by mobile and api
```

- Mobile never touches the database and never holds storage or DB credentials.
- API is the only client of PostgreSQL.
- **All business and permission rules live in API services and policies.**

## 6. Folder structure

```
/
├─ CLAUDE.md  AGENTS.md
├─ apps/
│  ├─ mobile/      Expo app: routes, components, API client. No business rules
│  └─ api/         Express: auth, validation, policies, services, SQL
├─ packages/
│  └─ contracts/   Zod schemas, enums, types. No I/O
├─ database/
│  ├─ migrations/  Ordered .sql files, append-only
│  ├─ bootstrap/   Database accounts, run once per server
│  └─ tests/       Constraint tests
├─ infra/          Dockerfiles, compose files, backup/restore scripts
└─ docs/          Project docs; reference/ holds the old schema.sql and plan.md
```

Dependencies: `mobile → contracts ← api → database`. `mobile` never imports from `api`.

## 7. Database conventions (schema: database.md)

- Plain SQL migrations. Never edit an applied one.
- `snake_case`; plural tables; `uuid` user keys; `bigint` identity elsewhere; `timestamptz`.
- Fixed value sets: `text` + `CHECK`.
- Database enforces keys, checks, uniqueness. Services enforce rules.
- Parameterized queries only.
- Do not invent tables or columns. A change to `database.md` needs approval.

## 8. Authentication and authorization

- Argon2id passwords; short-lived access JWT; rotating refresh JWT stored hashed.
- Role, status and permissions are read from the database per request, never trusted from the token or client.
- Every endpoint calls a policy. Default deny. Hiding UI is not security.
- `pending` and `rejected` users reach only their own status and sign-out.
- Role level is **not** an access check. Policies list roles explicitly.

Role keys: `general_member`, `committee`, `hr_member`, `trainee`, `representative`, `research_head`, `it_head`, `hr_head`, `department_head`, `dg`, `md`.

Team model: `departments` (head, one Trainee) and `department_members`. Every Dars area is a department. A person may be in several.

## 9. API conventions `[PROPOSED]`

`/api/v1`, JSON, camelCase. Success `{ "data": ... }`, error `{ "error": { "code", "message", "details" } }`. Zod on every input. `bigint` ids travel as strings. Detail: architecture.md §7.

## 10. Frontend conventions `[PROPOSED]`

- Expo Router, file-based. Route files stay thin.
- Server data only through TanStack Query; no copies in global state.
- Tokens in `expo-secure-store`.
- Every screen has loading, empty, error and denied states.
- Theme values from one file. Strings externalized for Urdu (RTL).

## 11. Phases (detail: phases.md)

0 Prerequisites → 1 Foundation → 2 Auth → 3 Users/roles → 4 Profiles/hierarchy → 5 Areas/events → 6 Meetings → 7 Tasks → 8 Personal development → 9 Dashboards/stats → 10 Research/opportunities → 11 HR/management → 12 Notifications/Urdu → 13 Testing/production.

## 12. Non-negotiables

1. Inspect files before changing them.
2. No destructive database or infrastructure action without explicit approval.
3. No secrets in code, docs, logs or commits.
4. `docs/reference/` and the PDF are read-only. Never run `docs/reference/schema.sql`: it is Supabase SQL, not a migration.
5. One feature at a time. Done means database, API, mobile and tests verified.
6. Unknown means ask.

## 13. Commands

Record only commands that were run successfully. Run from the repository root.

| Action | Command |
|---|---|
| Apply migrations to the development database | `npm run db:migrate` |
| Start the API on port 4000 | `npm run dev:api` |
| Open the app in a browser | `npm run web -w @iqamat/mobile` |
| Lint, types, tests | `npm run lint`, `npm run typecheck`, `npm test` |
| Build the API | `npm run build -w @iqamat/api` |
| Make the first MD (after sign-up and email confirmation) | `npm run create-md -w @iqamat/api -- <email>` |

Local database (PowerShell). Start it after every restart of the PC:

| Action | Command |
|---|---|
| Start | `& "D:\Projects\Iqamat_App\pgsql\18\bin\pg_ctl.exe" start -D D:\Projects\Iqamat_App\pgsql\data -l D:\Projects\Iqamat_App\pgsql\server.log` |
| Status | `& "D:\Projects\Iqamat_App\pgsql\18\bin\pg_ctl.exe" status -D D:\Projects\Iqamat_App\pgsql\data` |
| Stop | `& "D:\Projects\Iqamat_App\pgsql\18\bin\pg_ctl.exe" stop -D D:\Projects\Iqamat_App\pgsql\data` |

`npm test` erases and rebuilds `iqamat_test`. It refuses a database whose name does not end in `_test`.
