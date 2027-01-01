# Iqamat e Islam App: Project Plan

Status: Phases 1 to 6 are built and tested. A friends version (APK) is working. Next: decide how to go live on Google Play.
This file is a plain summary of what exists, how it is organised, how to build and publish it, and what is left to do.

---

## 1. What the app is

A mobile app (Android first) for a Dars-e-Quran / Islamic student association. It manages members, roles, Dars areas, events, meetings, tasks, a card system, personal development (Quran, Namaz, volunteer hours), Dars attendance and statistics.

- Language: English first. Urdu can be added later.
- Look: the same dark navy and cyan theme as the existing website (colors live in `src/lib/theme.ts`).
- Everyone signs up, then waits for approval. Nothing is open until the MD approves the account.

---

## 2. Where everything lives

| Version | App folder | Database (Supabase project) | Purpose |
|---|---|---|---|
| **Working** | `iqamat-app` | The original project | Your experiments and new features |
| **Friends / test** | `iqamat-app-friends` | `iqamat-friends` | Frozen copy that friends test through an APK |
| **Live** (planned) | Built from the friends folder | The friends project, cleaned of test accounts, on the paid plan | Real members, from the Play Store |

Rule of thumb for any change: **working copy, then friends, then live.**

Files that were delivered along the way (keep them together in one folder):

- `schema.sql`: the complete final database structure for a **new, empty** project.
- `friends_database_setup.sql`: the same result, built phase by phase, also for a new empty project.
- `phase1_foundation.sql` to `phase6_stats_attendance.sql`: the small step-by-step files. Use these on a project that already exists.
- `iqamat-phase6.zip` (latest app source), `iqamat-friends-build-kit.zip` (icon, `app.json`, `eas.json`), `supabase.ts`, `package.json`.

---

## 3. Technology

- **App:** Expo (React Native) with Expo Router, TypeScript. One codebase for Android and iPhone.
- **Backend:** Supabase (Postgres database, login, security rules). The app talks to it directly.
- **Builds:** EAS Build in the cloud (an APK for friends, an AAB for the Play Store).
- **Source layout:** `src/app` (screens), `src/components`, `src/lib` (Supabase client, theme, helpers).
- **Settings in `.env`:** `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`. The anon key is public by design. **Never put the service (secret) key in the app, in a file, or in a chat.**

---

## 4. People and permissions

Every person has **two roles**: a managerial role (given by the admin side) and a card (Metal, Silver, Gold or Diamond, each with levels A to D, 16 in all).

| Managerial role | Summary |
|---|---|
| General Member | Base member. Events, trackers, Dars areas, meeting requests to their area's Representative. |
| Committee | Follows one head. Meetings, tasks, committee page. |
| Trainee | Assists a Representative. Proposes tasks that the Representative approves. |
| HR Member | Follows the HR Head. Can give card tasks (not approve). |
| Representative | Leads one Dars area and its committee. Posts Dars, reports attendance, gives tasks. |
| Research Head, IT Head, HR Head | Lead a department committee. Post workshops (Research, IT). HR Head approves card tasks. |
| DG | Gives tasks to heads, receives meeting requests, sees all statistics. |
| MD | The admin. Full power, the only one who can delete users. Never receives tasks or invitations. Has a personal to-do list. |

Key rules already enforced by the database:

- One Representative per Dars area, and one area per Representative.
- A head only gives tasks and invitations to their own team. The MD and DG pick people by role and name search.
- Only the MD and HR Head approve card tasks. The MD never receives card tasks.
- Committee members cannot see each other's cards.
- Each member sees only their own tracker records. Heads see totals for their own team only.
- Every role, card and approval change is written to a history log.

---

## 5. What is built

**Phase 1: foundation.** Sign-up with approval, login, the 10 roles, 16 cards, admin tools (approve, change role or card, delete), card change requests (7-day rule), history log, my profile.

**Phase 2: dashboard, events, areas.**
- Home dashboard, Dars areas (schedule, map, contact), events (Dars, workshops, Collective Dawah, special), registration, calendar.
- Posting rules per role, registrant list with contacts for organisers, teams and committee pages.
- Meetings with answers (coming / can't come, reason, suggested time), meeting requests.

**Phase 3 and 4: work features.**
- Team tasks (whole team or chosen people, hand in, approve or ask for changes, Trainee proposals).
- Marks and notifications inside the app for the person who gave a task, colours when everyone finished.
- MD to-do list.
- **Card tasks** (given to a card, a tier or chosen people) with a time-left clock.
- Meeting requests for every role, with answers kept under "My requests".

**Phase 5: personal development.** Quran days, Namaz (Fajr and Isha, jamaat in green and alone in blue), volunteer hours (timer, manual, planned), goals and templates, weekly charts, "This week" card on Home, team progress for heads.

**Phase 6: attendance and statistics.** Representatives report Dars attendance (committee members who came plus a number of others), statistics with charts for the MD, DG, Representatives and heads (scoped by role), choose the Dars area when giving the Representative role, meeting requests to a DG.

**Friends build:** app icon from the logo, Android app ID `com.iqamateislam.app`, an APK built with EAS pointing at the friends database.

---

## 6. Database overview (25 tables)

| Area | Tables |
|---|---|
| People and roles | `profiles`, `managerial_roles`, `cards`, `card_change_requests`, `role_change_requests`, `extra_permissions`, `audit_log` |
| Areas and events | `dars_areas`, `events`, `event_registrations`, `dars_attendance`, `dars_attendance_members` |
| Meetings | `meetings`, `meeting_participants`, `meeting_requests` |
| Tasks | `tasks`, `task_assignees`, `todos`, `card_tasks`, `card_task_assignees` |
| Personal development | `quran_days`, `namaz_log`, `volunteer_entries`, `tracker_goals`, `goal_templates` |

How it is designed:

- **No direct writes from the app.** Changes go through checked database functions (about 89 in total), so the rules cannot be skipped.
- **Row security on every table.** People can read only what their role allows.
- A new login automatically gets a pending profile (a trigger on the login table).
- Dates for Dars attendance use the Asia/Karachi time zone. Weeks run Monday to Sunday.

---

## 7. Running and building

Run the app while developing:
```
npx expo start --clear
```

Build the friends APK (inside `iqamat-app-friends`):
```
eas build -p android --profile preview
```
Answer **No** when it asks about running on an emulator. Open the link on an Android phone and allow "install unknown apps".

Problems met so far, and the fix:

| Problem | Fix |
|---|---|
| `git command not found` during `eas build` | Install Git from git-scm.com, restart VS Code. |
| Build fails at "Bundle JavaScript" (`window is not defined`) | In `app.json` set `web.output` to `"single"` and use the safe `src/lib/supabase.ts`. |
| `npm install` stops with an ERESOLVE conflict on a fresh install | Use `npm install --legacy-peer-deps`. Keep the existing `package-lock.json` otherwise. |
| Start tool or package version errors | Keep `package.json` on the Expo 58 set that was provided, then delete `node_modules` and `package-lock.json` and reinstall. |
| App will not open in Expo Go | Update Expo Go on the phone to the latest version. |
| `npm audit` warnings | Ignore for now. Do not run `npm audit fix --force`. |

---

## 8. Going live on Google Play: checklist

1. Decide the live database: reuse the friends project after deleting test accounts, and upgrade it to the paid plan (backups, no pausing).
2. Move the website's members, cards and tasks into it (needs a fresh export from the website's phpMyAdmin).
3. Create the Google Play developer account (one-time $25). A personal account needs a closed test (12 testers, 14 days) before production. An organization account may skip that. Check Google's current rules before choosing.
4. Add a `production` profile to `eas.json` that builds an **AAB** and points at the live database.
5. Build the missing pieces: **account deletion** (in the app and a web link), a **privacy policy** page, an optional **minimum-version check**.
6. Prepare the store listing: name, short and long description, 512×512 icon, 1024×500 banner, at least two phone screenshots (use made-up names), data-safety form, content rating.
7. Create an approved **demo account** and give its login to Google under App content, then App access.
8. Closed test with friends, then production.

---

## 9. Updating the app and the database safely

- **Normal update:** build a new AAB (the version number rises automatically), upload it to the Play Console, wait for review. Users update on their phones. Their data stays on the server.
- **Quick fix (screens and text only):** Expo over-the-air updates (`eas update`), no store review. Needs one setup release first.
- **The database does not change when the app updates.** You change it by running SQL in Supabase.

Rules once real members use it:

1. Run the new SQL on the live database **first**, then release the app that needs it.
2. **Only add** things (tables, columns, functions). Never rename or delete something an older app version uses.
3. To remove or rename: add the new one, release an app that uses it, wait until nearly everyone has updated, then remove the old one.
4. Test every change on the friends project first. Back up before big changes.

---

## 10. Still to build (backlog)

Roughly in the order that makes sense:

1. **Before launch:** account deletion, privacy policy, minimum-version check, production build profile, website data move.
2. **Push notifications:** phone alerts for tasks, meeting invitations and answers, goals reached or missed, low Quran or Namaz attendance.
3. **Opportunities:** jobs, internships and technical workshops with filters and registration.
4. **Extras:** suggestions to heads with status, submit research, "become committee" request, contact page.
5. **Research topics** with progress, join requests and a built-in chat.
6. **Heads' content tools:** media posts marked public or classified, Dars notes, workshop notes.
7. **Management extras:** One Hour Plan, tenure goals, trainee improvement plan, head-to-head space, HR Member reports with HR Head approval.
8. **Polish:** meetings in the calendar, forgot-password, Urdu language, a design pass, over-the-air updates, backup of the code to GitHub.

---

## 11. Decisions and assumptions to remember

- Namaz covers **Fajr and Isha only**, as in the original notes. Jamaat and alone are tracked separately.
- Trackers allow marking the **last 30 days**.
- **HR Member** cannot request a meeting with the MD (it sits at Committee level). **Committee** members can request a meeting from the head they follow.
- Committee members see only their own card on the committee page. Their head's card is hidden too.
- Event "how many came" uses **registrations**. Only Dars has real attendance reports.
- Dars attendance total = committee members marked present + the number of others.
- Heads like the Research, IT and HR Head see statistics for their own committee and what they organised. The MD and DG see everything.
- The anon key is public. The service key must never leave Supabase.

---

## 12. Open questions

1. Personal or organization Google Play developer account?
2. Should committee members see their head's card?
3. Should HR Members be able to request meetings with the MD?
4. Which comes first after launch preparation: push notifications, opportunities or the extras?
