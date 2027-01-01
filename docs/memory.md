# Project memory

Current state only. Update at the end of each session. No secret values here.

## 1. State (2027-01-01)

- Phases 1 to 3 are built and work locally: 4 migrations (14 tables). Phase 3: sign-up decisions, roles, cards, extra permissions, role and card requests, deletion requests, history. 246 automated tests pass (192 API and database, 54 app). The main flows were tried in the browser.
- CI passed for Phases 1 and 2 (all four jobs, Docker image included). Phase 3 is on the branch `feat/3-users-roles-permissions`; CI has not run on it yet.
- Open from every phase: run on a real Android phone. Open from Phase 1: Oracle Object Storage check.
- Open from Phase 2: real emails (Q7; until then they are files in `apps/api/.mail`), profile picture at sign-up (needs Object Storage).
- The extra permissions `assign_card_tasks` and `generate_reports` can be given but do nothing until Phases 7 and 11.
- Phases 1 and 2 are on `main`. GitHub repository: `Abdullah-Siddique-Dev/iqamat_app` (public).
- PostgreSQL 18.7 runs on the development PC from `../pgsql`, on `127.0.0.1:5432` only. Passwords: `../pgsql/pgpass.conf` and `apps/api/.env`, both outside Git.
- The rest of the schema in `database.md` was run once and tested (55 tables, 92 checks), and becomes migrations phase by phase.
- Next: Phase 4. Blocked by Q13, Q15 (Trainee layout), Q33.

## 2. Decisions (owner, 2026-12-31)

| Decision | Closes |
|---|---|
| Stack as in `CLAUDE.md` §4. No Supabase. `pg` + SQL migrations, no ORM | |
| New build from scratch; the earlier Expo app is not reused | Q1 |
| PHP website out of scope: no reference, no data import | Q4, Q10, Q11 |
| Same concept as before, schema designed specifically for PostgreSQL | Q22 |
| Business and permission rules in TypeScript services | Q5 |
| Zod, TanStack Query, REST | Q6 |
| Launch on Google Play | Q3 |
| Dars areas are departments; MD adds and renames departments; a person may be in several | |
| A new `department_head` role heads departments the MD adds (11th role) | Q30 |
| `department_head` gets common head features only (C16) | |
| When a head loses the role, members stay and the head position is vacant (C15) | |
| Login is email only; no username | Q25 |
| Database blocks a second MD, Research, IT or HR Head | Q18 |
| Repository root is the `App` folder | Q20 |
| `schema.sql` and `plan.md` copied unchanged into `docs/reference/` | Q32 |
| One managerial role per person across all departments | Q31 |
| HR stays separate: Committee cannot join HR; HR Members are only in HR | Q31 |
| Start with Research, IT and HR departments; the MD adds the rest in the app | Q24 |
| Dark navy and cyan theme | Q23, theme part |
| No Docker on the development PC: portable PostgreSQL 18 there; Docker only in GitHub Actions and on the server | |
| Oracle (OCI) hosts the backend and the production database. Neon is a test database for the time being | Q34 |
| Build the application, phase by phase | |
| Defaults C1–C14 approved as written in `prd.md` §7 (2027-01-01) | Q2 |
| Sign-up with Gmail addresses only (C10, 2027-01-01) | Q9 |
| No phone sign-up in version 1 (J2 deferred, 2027-01-01) | Q8 |
| The GitHub repository is public (2027-01-01) | |
| The MD holds a card like everybody else (2027-01-01) | Q12 |
| A person whose role is removed becomes a General Member (2027-01-01) | Q26 |
| Account deletion: the person sends a request, the MD carries it out; no "refuse" (2027-01-01) | Q21 |

## 3. Open questions

Answer moves the row to §2.

| ID | Question | Blocks |
|---|---|---|
| Q7 | Email provider for verification and reset? | Real sign-ups |
| Q36 | Approve: password 10 to 128 characters, and the other values in `architecture.md` §6? | Production |
| Q37 | May people who wait for approval or were rejected ask for deletion in the app? Google Play asks for a deletion path for every account; today they see only status and sign-out, and the MD can delete them | Google Play release |
| Q13 | May committee members see their head's card? | Phase 4 |
| Q14 | May HR Members request meetings with the MD? | Phase 6 |
| Q15 | PDF §9: approve Trainee and HR Head layouts, HR Head level, card-task targeting (design: card, tier, people) | Phases 4, 7, 11 |
| Q16 | OCI VM shape (Arm or x86), region, domain name? | Phase 13 |
| Q17 | Google Play account: personal or organization? | Phase 13 |
| Q19 | Push notification provider? | Phase 12 |
| Q23 | Provide logo files (placeholder icon until then) | Phase 13 |
| Q27 | What does task status "approval required" mean: proposal awaiting approval, or submission awaiting review? | Phase 7 |
| Q28 | Keep the MD's personal to-do list (not in the PDF)? | Phase 7 |
| Q29 | Hiring final approval: MD and DG both, or either? | Phase 11 |
| Q33 | May one person head, or be Trainee of, several departments? (schema allows it, except one Dars area per Representative) | Phase 4 |
| Q35 | Android package name, for example `com.<organization>.iqamat`? It can never change after the first Google Play release | First Android build |

## 4. Observations

- `plan.md` mentions phase SQL files and `theme.ts`; none were provided.
- Development PC (checked 2026-12-31): 7.9 GB RAM (Docker Desktop minimum is 8 GB), 5.3 GB free on C, 129 GB free on D. Keep large tools on D.
- The disk of the development PC is slow: the first test or app start after a restart can take a minute. That is not a hang.
- Versions are held back on purpose: TypeScript 6.0 (Expo 58 and typescript-eslint do not support 7), React Native 0.88 (the version of Expo 58), ESLint 9 (Expo's plugins do not support 10).
- `npm audit` (2027-01-01): 25 advisories. 4 high (`parse5`) are in test tools only, not in the API or the app. 21 moderate (`glob`, `minimatch`) are in the migration and Expo build tools and need untrusted file patterns, which we never pass. Do not run `npm audit fix --force`: it makes breaking version changes.
