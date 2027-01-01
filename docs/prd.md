# Product requirements

Source: Final Requirements Document v1.0 (2026-10-20). `§` = PDF section. New build: nothing here is built yet. Every ID is assigned to one phase in `phases.md`.

## 1. Product

Membership and activity app for a Dars-e-Quran / Islamic student association: members, events, research, tasks, meetings, personal progress. Launch on Google Play. English first.

## 2. Requirements

### Joining and profile (§2)

| ID | Requirement |
|---|---|
| J1 | Sign up with a Gmail address and email verification |
| J2 | A phone number can also be used. **Not in version 1** (owner, 2027-01-01) |
| J3 | Enter name, email, picture; choose a card |
| J4 | While pending, only a waiting-for-approval screen |
| J5 | MD ignores, or approves and assigns a role; card confirmed or changed at the same time |
| J6 | Most new people start as General Member |
| P1 | Change password and profile picture |
| P2 | Name, bio, profession (university, 12th or 10th class, working) |
| P3 | Change Dars area; nearest area with its head's contacts |
| P4 | Login is the email address; no username (PDF "user ID") |

### Roles and cards (§3)

| ID | Requirement |
|---|---|
| R1 | Ten managerial roles (plus `department_head`, DP4), assigned only by the admin side |
| R2 | Each level gets everything below it, plus its own (see C13) |
| R3 | Fixed headcounts (table in §3) |
| CD1 | 16 cards: Metal, Silver, Gold, Diamond × A–D |
| CD2 | Admin can rename a card or add a description |
| CD3 | Sign-up card is a request until confirmed |
| CD4 | A different card may be requested after 1 week; admin decides |
| CD5 | Card affects Management Tasks only, reflected in Personal Development; never screen access |
| CD6 | Card tasks aimed at a card or at individuals: submit, approve, progress shown |

### Permissions and safeguards (§4, §8)

| ID | Requirement |
|---|---|
| A1 | Permission table in §5 |
| A2 | MD can give any extra authority to anyone |
| A3 | Only MD deletes users or data |
| F1 | History log of every role, card and approval change: who requested, who approved, when |
| F2 | The MD account cannot be removed by mistake |
| F3 | HR role changes always need MD approval |

### Departments (owner, 2026-12-31; not in the PDF)

| ID | Requirement |
|---|---|
| DP1 | Each Dars area is a department, with its Representative as head and one Trainee |
| DP2 | The MD adds and renames departments |
| DP3 | A person may belong to several departments, with one managerial role across all of them |
| DP4 | A department the MD adds is headed by the `department_head` role |

### Tasks and approvals (§5)

| ID | Requirement |
|---|---|
| T1 | MD → DG and heads; DG → heads; head → Trainee and Committee |
| T2 | Trainee proposes tasks to Committee; Representative approves first |
| T3 | Title, description, start date, due date and time, priority, type, co-assignees, helping material |
| T4 | Statuses include pending, approval required, submitted, approved; a physical task can be marked done |
| T5 | Hiring: Representative suggests (name, area, traits, strengths, Dars and Quran attendance) → Research Head → MD and DG → Committee. IT Head may suggest after Representative approves |
| T6 | Research tasks: Research Head approves → MD and DG give final approval |

### General Member (§6.1)

| ID | Requirement |
|---|---|
| G1 | Dashboard: section summaries with Show more, metrics, charts, public documents from heads, day/week/month calendar. The Representative sees it |
| G2 | Events with date, time, venue, topic; register; reminders |
| G3 | Upcoming Dars from areas; notice when rescheduled or relocated |
| G4 | Workshops posted by Research Head or IT Head; others' notes and follow-ups afterwards |
| G5 | Collective Dawah sessions posted by Research Head |
| G6 | Research topics: view progress, request to join, head assigns share and deadline, submit, review states |
| G7 | Research chat between members and heads |
| G8 | Research reminders: 7 days, 3 days, 24 hours, or manual |
| G9 | Quran attendance by day; weekly archive; graphs; low-attendance reminders |
| G10 | Namaz: Fajr and Isha, with or without jamaat; same reminders and records |
| G11 | Volunteer hours: weekly or monthly goal or head's template; timer; notes; planned hours; reminder and appreciation messages |
| G12 | Dars areas (view): info, stats, pie/line/histogram charts, two-area comparison, committee and Representative |
| G13 | Jobs and internships with filters (field, experience, type); external apply links |
| G14 | Technical workshops: title, speaker, date, time, venue, contents; register; reminders |
| G15 | Personal stats: attendance history, weeks above/below target, consistency; research with views, references, status; hours against goals |
| G16 | Suggestions to a department or area; head replies pending, working on it, implemented |
| G17 | Submit own research with title, date, department or area |
| G18 | Become Committee: skills form to the concerned head, with status |
| G19 | Contact details of members and heads; refer friends. Not a messenger |

### Committee and Trainee (§6.2, §6.3)

| ID | Requirement |
|---|---|
| K1 | Technical dashboard as main home; member dashboard second |
| K2 | Meetings with head: title, agenda, date, time, location, host contact, urgent or general; mandatory go into calendar; optional: willing or not |
| K3 | Request meetings with head and other heads; head approves, declines, keeps pending, or approves with changes |
| K4 | Job responsibilities page, view only, head keeps it updated |
| K5 | Tasks from the head with status and details |
| K6 | Special Dars and workshops; the member's regular area Dars added as compulsory |
| K7 | Meetings with DG or MD, compulsory or optional |
| K8 | Contacts of heads, representatives, MD, DG, departments |
| K9 | One Hour Plan, 2–3 times a week: details and tasks submitted at the end |
| K10 | Submission portal for reports, tasks, research material |
| TR1 | Task inbox from Representative with progress and responsibilities |
| TR2 | Write tasks for Committee, held for Representative approval |
| TR3 | Representative tracks the trainee's improvement plan |

### Heads (§6.4)

| ID | Requirement |
|---|---|
| H1 | Meetings; tasks from MD or DG; request a meeting with title, reason, who, urgency 0–5, invitees, expected time |
| H2 | One Hour Plan: split MD/DG tasks among the team |
| H3 | Team: profiles, collaborations, current tasks, performance (tasks, Dars, meeting, Namaz, Quran) |
| H4 | Delegate tasks and meetings (mandatory for all, selected, or optional); long-term responsibilities without due date |
| H5 | Tenure plans: goals broken into smaller ones, trainee and committee progress, goals from MD/DG |
| H6 | Head-to-head space to talk and schedule meetings |
| H7 | Representative adds Dars details, shown on calendars |
| H8 | Research Head adds workshops and Dawah sessions |
| H9 | Research Head approves research tasks and hires; forwards |
| H10 | IT Head: posts and media, public or classified, Dars notes (forwardable as research), technical workshops, member suggestions |

### HR, DG, MD (§6.5, §6.6)

| ID | Requirement |
|---|---|
| HR1 | HR Head: leads HR Members, assigns and approves card tasks, assigns duties to Committee and HR team, approves reports, requests role approvals and removals from MD |
| HR2 | HR Member: assigns card tasks; drafts and submits reports, released after HR Head approval |
| D1 | DG/MD start a One Hour Plan and assign tasks to heads |
| D2 | DG/MD delegate, announce or schedule meetings, assign tenure goals |
| D3 | DG/MD approvals: research tasks, hiring, new registrations, trainees (see C12) |
| D4 | MD and DG schedule or request meetings with each other |
| D5 | Heads' meeting attendance, task and goal completion |
| D6 | Manage all members, roles, cards; area stats; member progress; admin overview |

### Shared, language, launch (§1, §7)

| ID | Requirement |
|---|---|
| S1 | Notifications and reminders: events, research, goals, Dars changes, approvals, appreciation, low attendance; automatic or sent by heads and admins |
| S2 | Calendar on every dashboard; mandatory items added automatically |
| S3 | Meetings mandatory, optional or urgent; anyone can raise a time concern and see approved, denied, pending |
| S4 | IT Head decides public or role-limited content |
| S5 | Pie charts, line charts, histograms |
| S6 | File uploads: research, reports, Dars notes, media |
| L1 | English first |
| L2 | Urdu later |
| PL1 | Published on Google Play |

## 3. Roles

| Level | Key | People |
|---|---|---|
| 1 | `general_member` | any |
| 2 | `committee` | any |
| 2 | `hr_member` | any |
| 3 | `trainee` | 1 per department |
| 4 | `representative` | 1 per Dars area |
| 4 | `research_head`, `it_head`, `hr_head` | 1 each |
| 4 | `department_head` (owner, not in the PDF) | 1 per department the MD adds |
| 5 | `dg` | 2 |
| 6 | `md` | 1 (admin, represents the Founder) |

**Heads** = `representative`, `research_head`, `it_head`, `hr_head`, `department_head`.

## 4. Cards

16 fixed cards. Names and descriptions editable. Changes are confirmed by MD or a holder of `assign_cards`.

## 5. Permissions

### PDF table (§4)

| Power | MD | HR Head | HR Member |
|---|---|---|---|
| Approve/ignore sign-ups | Yes | No | No |
| Assign/change managerial role | Yes | With MD approval | No |
| Remove a role | Yes | With MD approval | No |
| Assign/change authority and card | Yes | No | No |
| Card tasks | Assign, approve | Assign, approve | Assign only |
| Duties to Committee and HR team | Yes | Yes | No |
| Member reports | Yes | Yes | With HR Head approval |
| Delete user or data | Yes | No | No |
| Database and admin dashboard | Full | HR sections | No |

### Rules for the policy layer `[PROPOSED]`

Source: `PDF`, or `OLD` = behaviour of `schema.sql`.

| Action | Allowed | Source |
|---|---|---|
| Approve, reject user | MD, `approve_users` | PDF, OLD |
| Set role | MD, `assign_roles` (never `md`) | OLD |
| Request role change or removal | HR Head; MD decides | PDF |
| Set card, decide card request | MD, `assign_cards` | OLD |
| Request card change | Approved user; new card; none pending; 7 days since last change | PDF, OLD |
| Delete user, grant permission | MD; never the MD account (F2) | PDF |
| Ask for deletion of the own account | Approved user except the MD; can be withdrawn | Owner (Q21) |
| Own role or card through an extra permission | Nobody; only the MD changes their own card | F2, F3 |
| `assign_roles` for HR Head, HR Member | Never: HR role changes always need the MD | PDF F3 |
| List members | MD, DG, HR Head, `view_all_members`, `assign_roles`, `assign_cards` | PDF §6.6, OLD |
| Add, rename department; set head and Trainee | MD | Owner |
| Manage department members, set Representative | MD | OLD |
| Department membership | Committee, HR Member; several allowed. Committee not in HR; HR Member only in HR | Owner |
| Head loses role | Department head becomes vacant; members stay (C15) | Owner |
| Create task | MD: anyone; DG: heads; head: own team; HR Head: also any Committee member (C2); Trainee: proposal to the committee of the department they assist | PDF, OLD |
| Approve proposal | Head of that department, or MD | PDF |
| Create card task | MD, HR Head, HR Member, `assign_card_tasks` | PDF, OLD |
| Review card task | MD, HR Head | PDF |
| Create meeting | MD, DG: approved members; heads: own team | OLD (C14) |
| Request meeting | Committee → head and other heads; heads → MD, DG; DG → MD | PDF (C5) |
| Post event | MD, DG: any; Representative: own-area Dars; Research Head: workshop, dawah; IT Head: workshop, technical workshop | PDF (C3) |
| Report Dars attendance | Representative of the area (own committee), MD | OLD |
| Trackers | Own records only; not older than 30 days | OLD |
| Volunteer entry | 1–1440 minutes; backfill 31 days; planned entries in the future | OLD |
| Statistics | MD, DG: all; heads: own scope; area statistics: all members | PDF, OLD (C6) |

Extra permission keys (OLD): `approve_users`, `assign_roles`, `assign_cards`, `assign_card_tasks`, `generate_reports`, `view_all_members`.

## 6. State flows `[PROPOSED]`

| Object | States |
|---|---|
| User | `pending` → `approved` or `rejected` |
| Task | `proposed` → `active` or `rejected`; `active` → `cancelled` |
| Assignee | `pending` → `submitted` → `approved` or `changes_requested`; research: `submitted` → `forwarded` → `approved` |
| Meeting request | `pending` → `approved` or `declined` |
| Research contribution | `requested` → `assigned` → `submitted` → `in_review` → `changes_assigned` or `accepted` |
| Hiring | `pending_representative` (IT Head suggestions) → `pending_research_head` → `pending_final` → `approved` or `declined` |
| Member report | `draft` → `submitted` → `approved` |

## 7. Points to confirm (all approved by owner)

The "Default" column is the rule.

| ID | PDF | Old behaviour or gap | Default |
|---|---|---|---|
| C1 | HR Head removes a role with MD approval | Only role change existed | Removal request |
| C2 | HR Head assigns duties to Committee | HR Head tasked own team only | Follow PDF |
| C3 | Workshops by Research Head or IT Head | IT Head: technical workshops only | Follow PDF |
| C4 | Trainee assists a head, one per department | Trainee only under a Representative | Any department, one each |
| C5 | Committee can request meetings with other heads | Own head only | Follow PDF |
| C6 | All members view area statistics | Heads, DG, MD only | Follow PDF |
| C7 | Fixed headcounts | Only one Representative per area | **Approved by owner:** database blocks a second MD, Research, IT or HR Head; API limits DG to 2 |
| C8 | Only MD deletes data | Users removed own tracker ticks and registrations | Keep own-record corrections |
| C9 | MD can give any authority | Six fixed keys | Six keys, extendable |
| C10 | Gmail sign-up | Any domain accepted | Gmail only |
| C11 | Area Dars weekly or monthly | Also `biweekly` | Weekly, monthly |
| C12 | §6.6: DG and MD approve registrations and trainees; §4 names MD only among MD, HR Head, HR Member | MD or `approve_users` | §4 |
| C13 | §3.1 inherits all lower levels; §6.4, §6.6 give heads, DG, MD only General Member plus their own | Explicit role lists | §6 lists |
| C14 | MD and DG schedule or request meetings with each other | MD could not be invited, only requested | Follow PDF |
| C15 | Not covered | Team released when its head lost the role | **Approved by owner:** members stay, head vacant |
| C16 | `department_head` permissions are not covered | Role did not exist | **Approved by owner:** common head features (§6.4) only; no event posting, research approval or card tasks |

## 8. PDF open items, build order, costs

- Open (§9): Trainee and HR Head layouts; HR Head at head level and HR Members at Committee level; card-task targeting; platforms (answered: Google Play).
- PDF phases (§10): accounts and admin; dashboards, events, areas; trackers; research, tasks, meetings, One Hour Plan; stats, opportunities, extras, Urdu. `phases.md` supersedes the order.
- Costs (§10): Google Play $25 once; domain $10–15 per year. The hosting figure predates OCI: re-estimate (Q16).
