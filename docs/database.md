# Database design `[PROPOSED]`

Native PostgreSQL 18. No Supabase, no ORM, no RLS, no stored business logic. Concepts come from the requirements PDF and `docs/reference/schema.sql`; rules live in TypeScript services.

**Run once on PostgreSQL 18.7 (2026-12-31):** 55 tables created; 92 of 92 constraint and permission tests passed. Phase 1 is in `database/migrations`; each later phase adds its own.

## 1. Conventions

| Topic | Rule |
|---|---|
| Keys | `uuid` for `users`, `files`, `refresh_tokens`; `bigint identity` elsewhere |
| Time | `timestamptz` for instants, `date` for calendar days |
| Fixed sets | `text` + `CHECK` |
| Delete | Personal rows cascade; authored content sets null and keeps a name snapshot |
| `updated_at` | Set by repository SQL; no triggers |
| Database enforces | Keys, checks, uniqueness, one-pending rules |
| Services enforce | Who may do what, state transitions, time windows |

`[Qn]` = open question in `memory.md`. It can change that line.

## 2. Schema by phase

### Phase 1: identity

```sql
create table roles (
  key   text primary key,
  name  text not null,
  level smallint not null check (level between 1 and 6)
);

create table cards (
  id          smallint generated always as identity primary key,
  tier        text not null check (tier in ('metal','silver','gold','diamond')),
  level       text not null check (level in ('A','B','C','D')),
  name        text not null check (length(btrim(name)) > 0),
  description text,
  is_active   boolean not null default true,
  updated_at  timestamptz not null default now(),
  unique (tier, level)
);

create table dars_areas (
  id                bigint generated always as identity primary key,
  name              text not null check (length(btrim(name)) > 0),
  frequency         text not null default 'weekly' check (frequency in ('weekly','monthly')), -- C11
  weekday           smallint check (weekday between 1 and 7), -- ISO: 1 = Monday
  start_time        time,
  schedule_note     text,
  location          text,
  map_url           text,
  contact_name      text,
  contact_phones    text[] not null default '{}',
  started_on        date,
  dars_plan         text,
  dawat_tableegh    text,
  is_active         boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create unique index dars_areas_name_uq on dars_areas (lower(name));

create table users (
  id                uuid primary key default gen_random_uuid(),
  email             text not null,
  phone             text,
  full_name         text not null check (length(btrim(full_name)) > 0),
  bio               text,
  profession_type   text check (profession_type in ('university','class_12','class_10','working')),
  profession_detail text,
  status            text not null default 'pending' check (status in ('pending','approved','rejected')),
  role_key          text references roles (key),
  card_id           smallint references cards (id),
  requested_card_id smallint references cards (id),
  card_changed_at   timestamptz,
  dars_area_id      bigint references dars_areas (id) on delete set null,
  email_verified_at timestamptz,
  approved_by       uuid references users (id) on delete set null,
  approved_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (status <> 'approved' or role_key is not null)
);
create unique index users_email_uq on users (lower(email));
create index users_area_idx on users (dars_area_id);
create index users_role_idx on users (role_key);
create index users_status_idx on users (status);
-- One holder each (approved). DG <= 2 is a service check.
create unique index users_single_holder_uq on users (role_key)
  where role_key in ('md','research_head','it_head','hr_head');

create table files (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid references users (id) on delete set null,
  object_key    text not null unique,
  original_name text not null,
  content_type  text not null,
  size_bytes    bigint not null check (size_bytes > 0),
  uploaded_at   timestamptz, -- null until the upload is confirmed
  created_at    timestamptz not null default now()
);
alter table users
  add column avatar_file_id uuid references files (id) on delete set null;

create table user_credentials (
  user_id       uuid primary key references users (id) on delete cascade,
  password_hash text not null,
  updated_at    timestamptz not null default now()
);

create table departments (
  id            bigint generated always as identity primary key,
  name          text check (length(btrim(name)) > 0),
  dars_area_id  bigint unique references dars_areas (id) on delete cascade,
  head_role_key text not null default 'department_head' references roles (key) -- role the head must hold
                check (head_role_key in ('representative','research_head','it_head','hr_head','department_head')),
  head_id       uuid references users (id) on delete set null,
  trainee_id    uuid references users (id) on delete set null, -- one per department
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (num_nonnulls(name, dars_area_id) = 1), -- an area department uses the area's name
  check (head_id <> trainee_id),
  check ((head_role_key = 'representative') = (dars_area_id is not null))
);
create unique index departments_name_uq on departments (lower(name));
create unique index departments_area_head_uq on departments (head_id) where dars_area_id is not null;
-- Exactly one Research, one IT and one HR department.
create unique index departments_head_role_uq on departments (head_role_key)
  where head_role_key in ('research_head','it_head','hr_head');
create index departments_head_idx on departments (head_id);
create index departments_trainee_idx on departments (trainee_id);

create table department_members ( -- a person may be in several departments
  department_id bigint not null references departments (id) on delete cascade,
  user_id       uuid not null references users (id) on delete cascade,
  added_at      timestamptz not null default now(),
  primary key (department_id, user_id)
);
create index department_members_user_idx on department_members (user_id);
```

Every Dars area gets one `departments` row, created in the same transaction as the area. Its `head_id` is the Representative (`head_role_key = 'representative'`). Departments the MD adds use `department_head`. The service rejects a head whose role differs from `head_role_key`.

`users.dars_area_id` = the area a person attends. `department_members` = the teams they work in.

Seeds: 11 rows in `roles`, 16 in `cards`, 3 in `departments`:

| name | head_role_key |
|---|---|
| Research | `research_head` |
| IT | `it_head` |
| HR | `hr_head` |

The MD can rename them, so code identifies a department by `head_role_key`, never by name.


| key | level | key | level |
|---|---|---|---|
| `general_member` | 1 | `it_head` | 4 |
| `committee` | 2 | `research_head` | 4 |
| `hr_member` | 2 | `hr_head` | 4 |
| `trainee` | 3 | `dg` | 5 |
| `representative` | 4 | `md` | 6 |
| `department_head` | 4 | | |

### Phase 2: sessions

```sql
create table refresh_tokens (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references users (id) on delete cascade,
  family_id  uuid not null,
  token_hash bytea not null unique,
  expires_at timestamptz not null,
  used_at    timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index refresh_tokens_user_idx on refresh_tokens (user_id);
create index refresh_tokens_family_idx on refresh_tokens (family_id);

create table email_tokens (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references users (id) on delete cascade,
  purpose    text not null check (purpose in ('verify_email','reset_password')),
  token_hash bytea not null unique,
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
create index email_tokens_user_idx on email_tokens (user_id);
```

### Phase 3: roles, permissions, history

`users.deletion_requested_at` and the blocked `truncate` are additions made for Q21 and F1.

```sql
create table card_change_requests (
  id                bigint generated always as identity primary key,
  user_id           uuid not null references users (id) on delete cascade,
  requested_card_id smallint not null references cards (id),
  status            text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_by        uuid references users (id) on delete set null,
  decided_at        timestamptz,
  remarks           text,
  created_at        timestamptz not null default now()
);
create unique index card_change_requests_pending_uq
  on card_change_requests (user_id) where status = 'pending';

create table role_change_requests (
  id             bigint generated always as identity primary key,
  target_user_id uuid not null references users (id) on delete cascade,
  kind           text not null check (kind in ('change','remove')), -- C1
  requested_role text references roles (key),
  requested_by   uuid references users (id) on delete set null,
  status         text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_by     uuid references users (id) on delete set null,
  decided_at     timestamptz,
  created_at     timestamptz not null default now(),
  check ((kind = 'change') = (requested_role is not null))
);
create unique index role_change_requests_pending_uq
  on role_change_requests (target_user_id) where status = 'pending';

create table user_permissions (
  user_id    uuid not null references users (id) on delete cascade,
  permission text not null, -- allowed values live in packages/contracts (C9)
  granted_by uuid references users (id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (user_id, permission)
);

create table audit_log (
  id           bigint generated always as identity primary key,
  action       text not null,
  subject_type text not null,
  subject_id   text not null,
  requested_by uuid, -- no foreign keys: history survives deletion
  actor_id     uuid,
  details      jsonb not null default '{}',
  created_at   timestamptz not null default now()
);
create index audit_log_created_idx on audit_log (created_at desc);
create index audit_log_subject_idx on audit_log (subject_type, subject_id);
-- History can be added to, never changed.
revoke update, delete, truncate on audit_log from iqamat_api;

-- The person asked for deletion; the MD carries it out (Q21).
alter table users add column deletion_requested_at timestamptz;
```

### Phase 5: events

```sql
create table events (
  id            bigint generated always as identity primary key,
  type          text not null check (type in ('dars','special','workshop','technical_workshop','collective_dawah')),
  title         text not null check (length(btrim(title)) > 0),
  description   text,
  speaker       text,
  contents      text,
  starts_at     timestamptz not null,
  ends_at       timestamptz,
  venue         text,
  map_url       text,
  contact_phone text,
  fee_text      text,
  area_id       bigint references dars_areas (id) on delete set null,
  is_compulsory boolean not null default false,
  status        text not null default 'scheduled' check (status in ('scheduled','cancelled')),
  created_by    uuid references users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);
create index events_starts_idx on events (starts_at);
create index events_area_idx on events (area_id);

create table event_registrations (
  event_id   bigint not null references events (id) on delete cascade,
  user_id    uuid not null references users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index event_registrations_user_idx on event_registrations (user_id);

create table event_notes (
  id         bigint generated always as identity primary key,
  event_id   bigint not null references events (id) on delete cascade,
  author_id  uuid references users (id) on delete set null,
  body       text not null,
  created_at timestamptz not null default now()
);
create index event_notes_event_idx on event_notes (event_id);
```

### Phase 6: meetings

```sql
create table meetings (
  id              bigint generated always as identity primary key,
  kind            text not null default 'meeting' check (kind in ('meeting','one_hour_plan')),
  title           text not null check (length(btrim(title)) > 0),
  agenda          text,
  starts_at       timestamptz not null,
  location        text,
  contact         text,
  priority        text not null default 'general' check (priority in ('urgent','general')),
  status          text not null default 'scheduled' check (status in ('scheduled','cancelled')),
  created_by      uuid references users (id) on delete set null,
  created_by_name text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index meetings_starts_idx on meetings (starts_at);

create table meeting_participants (
  meeting_id   bigint not null references meetings (id) on delete cascade,
  user_id      uuid not null references users (id) on delete cascade,
  is_mandatory boolean not null default true,
  response     text not null default 'pending' check (response in ('pending','willing','not_willing')),
  responded_at timestamptz,
  primary key (meeting_id, user_id)
);
create index meeting_participants_user_idx on meeting_participants (user_id);

create table meeting_concerns (
  id           bigint generated always as identity primary key,
  meeting_id   bigint not null,
  user_id      uuid not null,
  reason       text not null,
  suggested_at timestamptz,
  status       text not null default 'pending' check (status in ('pending','approved','denied')),
  decided_by   uuid references users (id) on delete set null,
  decided_at   timestamptz,
  created_at   timestamptz not null default now(),
  foreign key (meeting_id, user_id)
    references meeting_participants (meeting_id, user_id) on delete cascade
);
create unique index meeting_concerns_pending_uq
  on meeting_concerns (meeting_id, user_id) where status = 'pending';

create table meeting_requests (
  id                bigint generated always as identity primary key,
  requested_by      uuid not null references users (id) on delete cascade,
  requested_by_name text,
  target_id         uuid references users (id) on delete set null,
  title             text not null check (length(btrim(title)) > 0),
  reason            text,
  urgency           smallint not null default 3 check (urgency between 0 and 5),
  expected_at       timestamptz not null,
  status            text not null default 'pending' check (status in ('pending','approved','declined')),
  decision_note     text,
  decided_at        timestamptz,
  meeting_id        bigint unique references meetings (id) on delete set null,
  created_at        timestamptz not null default now(),
  check (requested_by <> target_id)
);
create index meeting_requests_requester_idx on meeting_requests (requested_by);
create index meeting_requests_target_idx on meeting_requests (target_id, status);

create table meeting_request_invitees (
  request_id bigint not null references meeting_requests (id) on delete cascade,
  user_id    uuid not null references users (id) on delete cascade,
  primary key (request_id, user_id)
);
```

### Phase 7: tasks and card tasks

```sql
create table tasks (
  id                  bigint generated always as identity primary key,
  kind                text not null default 'task' check (kind in ('task','responsibility')),
  title               text not null check (length(btrim(title)) > 0),
  description         text,
  type                text not null default 'other' check (type in ('physical','research','report','technical','other')),
  priority            text not null default 'medium' check (priority in ('low','medium','high','urgent')),
  starts_at           timestamptz,
  due_at              timestamptz,
  status              text not null default 'active' check (status in ('proposed','active','rejected','cancelled')),
  requires_approval   boolean not null default true,
  parent_task_id      bigint references tasks (id) on delete set null,
  meeting_id          bigint references meetings (id) on delete set null,
  department_id       bigint references departments (id) on delete set null, -- team context
  proposal_decided_by uuid references users (id) on delete set null,
  proposal_decided_at timestamptz,
  created_by          uuid references users (id) on delete set null,
  created_by_name     text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (starts_at is null or due_at is null or due_at >= starts_at),
  check (kind = 'task' or due_at is null)
);
create index tasks_created_by_idx on tasks (created_by);
create index tasks_parent_idx on tasks (parent_task_id);
create index tasks_department_idx on tasks (department_id);

create table task_assignees (
  task_id          bigint not null references tasks (id) on delete cascade,
  user_id          uuid not null references users (id) on delete cascade,
  status           text not null default 'pending'
                   check (status in ('pending','submitted','forwarded','approved','changes_requested')), -- Q27
  submission_note  text,
  submission_url   text,
  submitted_at     timestamptz,
  head_reviewed_by uuid references users (id) on delete set null, -- research: first approval
  head_reviewed_at timestamptz,
  reviewed_by      uuid references users (id) on delete set null,
  reviewed_at      timestamptz,
  review_note      text,
  primary key (task_id, user_id)
);
create index task_assignees_user_idx on task_assignees (user_id, status);

create table task_files (
  task_id bigint not null references tasks (id) on delete cascade,
  file_id uuid not null references files (id) on delete cascade,
  primary key (task_id, file_id)
);

create table task_submission_files (
  task_id bigint not null,
  user_id uuid not null,
  file_id uuid not null references files (id) on delete cascade,
  primary key (task_id, user_id, file_id),
  foreign key (task_id, user_id) references task_assignees (task_id, user_id) on delete cascade
);

create table card_tasks (
  id                bigint generated always as identity primary key,
  title             text not null check (length(btrim(title)) > 0),
  description       text,
  type              text not null default 'other' check (type in ('physical','research','report','technical','other')),
  priority          text not null default 'medium' check (priority in ('low','medium','high','urgent')),
  due_at            timestamptz,
  status            text not null default 'active' check (status in ('active','cancelled')),
  requires_approval boolean not null default true,
  target_kind       text not null check (target_kind in ('card','tier','people')),
  target_card_id    smallint references cards (id),
  target_tier       text check (target_tier in ('metal','silver','gold','diamond')),
  created_by        uuid references users (id) on delete set null,
  created_by_name   text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (
    (target_kind = 'card'   and target_card_id is not null and target_tier is null) or
    (target_kind = 'tier'   and target_tier is not null and target_card_id is null) or
    (target_kind = 'people' and target_card_id is null and target_tier is null)
  )
);
create index card_tasks_created_by_idx on card_tasks (created_by);

create table card_task_assignees (
  task_id         bigint not null references card_tasks (id) on delete cascade,
  user_id         uuid not null references users (id) on delete cascade,
  status          text not null default 'pending'
                  check (status in ('pending','submitted','approved','changes_requested')),
  submission_note text,
  submission_url  text,
  submitted_at    timestamptz,
  reviewed_by     uuid references users (id) on delete set null,
  reviewed_at     timestamptz,
  review_note     text,
  primary key (task_id, user_id)
);
create index card_task_assignees_user_idx on card_task_assignees (user_id, status);

create table card_task_files (
  task_id bigint not null references card_tasks (id) on delete cascade,
  file_id uuid not null references files (id) on delete cascade,
  primary key (task_id, file_id)
);

create table card_task_submission_files (
  task_id bigint not null,
  user_id uuid not null,
  file_id uuid not null references files (id) on delete cascade,
  primary key (task_id, user_id, file_id),
  foreign key (task_id, user_id) references card_task_assignees (task_id, user_id) on delete cascade
);
```

### Phase 8: personal development

```sql
create table quran_days (
  user_id    uuid not null references users (id) on delete cascade,
  day        date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);

create table namaz_log (
  user_id     uuid not null references users (id) on delete cascade,
  day         date not null,
  prayer      text not null check (prayer in ('fajr','isha')),
  with_jamaat boolean not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, day, prayer)
);

create table volunteer_entries (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references users (id) on delete cascade,
  kind       text not null check (kind in ('logged','planned')),
  started_at timestamptz not null,
  ended_at   timestamptz,
  minutes    integer check (minutes between 1 and 1440),
  note       text,
  created_at timestamptz not null default now(),
  check (ended_at is null or ended_at > started_at)
);
create unique index volunteer_entries_running_uq
  on volunteer_entries (user_id) where kind = 'logged' and ended_at is null;
create index volunteer_entries_user_idx on volunteer_entries (user_id, started_at);

create table tracker_goals (
  user_id             uuid primary key references users (id) on delete cascade,
  quran_days_per_week smallint not null default 5 check (quran_days_per_week between 1 and 7),
  namaz_per_week      smallint not null default 10 check (namaz_per_week between 1 and 14),
  volunteer_period    text not null default 'weekly' check (volunteer_period in ('weekly','monthly')),
  volunteer_minutes   integer not null default 420 check (volunteer_minutes between 0 and 20000),
  updated_at          timestamptz not null default now()
);

create table goal_templates (
  id         bigint generated always as identity primary key,
  name       text not null check (length(btrim(name)) > 0),
  period     text not null check (period in ('weekly','monthly')),
  minutes    integer not null check (minutes between 1 and 20000),
  created_by uuid references users (id) on delete set null,
  created_at timestamptz not null default now()
);
```

### Phase 9: Dars attendance

```sql
create table dars_attendance (
  id                bigint generated always as identity primary key,
  event_id          bigint not null unique references events (id) on delete cascade,
  area_id           bigint references dars_areas (id) on delete set null,
  held_on           date not null,
  others_count      integer not null default 0 check (others_count between 0 and 5000),
  note              text,
  submitted_by      uuid references users (id) on delete set null,
  submitted_by_name text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index dars_attendance_area_idx on dars_attendance (area_id, held_on);

create table dars_attendance_members (
  attendance_id bigint not null references dars_attendance (id) on delete cascade,
  user_id       uuid not null references users (id) on delete cascade,
  primary key (attendance_id, user_id)
);
create index dars_attendance_members_user_idx on dars_attendance_members (user_id);
```

Committee count and total are computed by query, not stored.

### Phase 10: research and opportunities

```sql
create table research_topics (
  id          bigint generated always as identity primary key,
  title       text not null check (length(btrim(title)) > 0),
  description text,
  deadline    date,
  head_id     uuid references users (id) on delete set null,
  status      text not null default 'open' check (status in ('open','completed')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table research_contributions (
  id              bigint generated always as identity primary key,
  topic_id        bigint not null references research_topics (id) on delete cascade,
  user_id         uuid not null references users (id) on delete cascade,
  subtopic        text,
  share_note      text,
  deadline        date,
  status          text not null default 'requested'
                  check (status in ('requested','assigned','submitted','in_review','changes_assigned','accepted','declined')),
  submission_note text,
  file_id         uuid references files (id) on delete set null,
  submitted_at    timestamptz,
  reviewed_by     uuid references users (id) on delete set null,
  reviewed_at     timestamptz,
  created_at      timestamptz not null default now(),
  unique (topic_id, user_id)
);

create table research_messages (
  id         bigint generated always as identity primary key,
  topic_id   bigint not null references research_topics (id) on delete cascade,
  sender_id  uuid references users (id) on delete set null,
  body       text not null,
  created_at timestamptz not null default now()
);
create index research_messages_topic_idx on research_messages (topic_id, created_at);

create table research_papers (
  id               bigint generated always as identity primary key,
  author_id        uuid references users (id) on delete set null,
  author_name      text,
  title            text not null check (length(btrim(title)) > 0),
  submitted_on     date not null,
  department_id    bigint references departments (id) on delete set null,
  file_id          uuid references files (id) on delete set null,
  status           text not null default 'pending'
                   check (status in ('pending','changes_required','head_approved','approved')),
  head_decided_by  uuid references users (id) on delete set null,
  head_decided_at  timestamptz,
  final_decided_by uuid references users (id) on delete set null,
  final_decided_at timestamptz,
  view_count       bigint not null default 0,
  created_at       timestamptz not null default now()
);

create table research_references (
  paper_id            bigint not null references research_papers (id) on delete cascade,
  referenced_paper_id bigint not null references research_papers (id) on delete cascade,
  primary key (paper_id, referenced_paper_id),
  check (paper_id <> referenced_paper_id)
);

create table opportunities (
  id           bigint generated always as identity primary key,
  kind         text not null check (kind in ('job','internship')),
  title        text not null check (length(btrim(title)) > 0),
  location     text,
  is_remote    boolean not null default false,
  last_date    date,
  description  text,
  requirements text,
  is_paid      boolean not null,
  field        text not null check (field in ('engineering','computer_science','arts','teaching','other')),
  experience   text,
  apply_url    text not null,
  posted_by    uuid references users (id) on delete set null,
  created_at   timestamptz not null default now()
);
```

### Phase 11: HR and management

```sql
create table suggestions (
  id                bigint generated always as identity primary key,
  author_id         uuid references users (id) on delete set null,
  department_id     bigint not null references departments (id) on delete restrict,
  body              text not null,
  proposed_solution text,
  status            text not null default 'pending' check (status in ('pending','working_on_it','implemented')),
  reply             text,
  replied_by        uuid references users (id) on delete set null,
  replied_at        timestamptz,
  created_at        timestamptz not null default now()
);

create table committee_applications (
  id           bigint generated always as identity primary key,
  applicant_id uuid not null references users (id) on delete cascade,
  department_id bigint not null references departments (id) on delete cascade,
  skills       text not null,
  contribution text,
  status       text not null default 'pending' check (status in ('pending','accepted','declined')),
  decided_by   uuid references users (id) on delete set null,
  decided_at   timestamptz,
  created_at   timestamptz not null default now()
);
create unique index committee_applications_pending_uq
  on committee_applications (applicant_id, department_id) where status = 'pending';

create table hiring_suggestions (
  id                        bigint generated always as identity primary key,
  candidate_id              uuid not null references users (id) on delete cascade,
  suggested_by              uuid references users (id) on delete set null,
  department_id             bigint references departments (id) on delete set null, -- forwarded to
  traits                    text,
  strengths                 text,
  status                    text not null
                            check (status in ('pending_representative','pending_research_head','pending_final','approved','declined')),
  representative_decided_by uuid references users (id) on delete set null,
  research_head_decided_by  uuid references users (id) on delete set null,
  final_decided_by          uuid references users (id) on delete set null, -- Q29
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);
create unique index hiring_suggestions_open_uq
  on hiring_suggestions (candidate_id)
  where status in ('pending_representative','pending_research_head','pending_final');

create table member_reports (
  id              bigint generated always as identity primary key,
  subject_user_id uuid not null references users (id) on delete cascade,
  author_id       uuid references users (id) on delete set null,
  body            text not null,
  file_id         uuid references files (id) on delete set null,
  status          text not null default 'draft' check (status in ('draft','submitted','approved')),
  approved_by     uuid references users (id) on delete set null,
  approved_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table goals ( -- tenure goals and trainee improvement plans
  id             bigint generated always as identity primary key,
  owner_id       uuid not null references users (id) on delete cascade,
  assigned_by    uuid references users (id) on delete set null,
  parent_goal_id bigint references goals (id) on delete cascade,
  title          text not null check (length(btrim(title)) > 0),
  description    text,
  progress       smallint not null default 0 check (progress between 0 and 100),
  target_date    date,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index goals_owner_idx on goals (owner_id);

create table job_pages ( -- job responsibilities, maintained by the head
  department_id bigint primary key references departments (id) on delete cascade,
  body       text not null,
  updated_at timestamptz not null default now()
);

create table head_messages (
  id         bigint generated always as identity primary key,
  sender_id  uuid references users (id) on delete set null,
  body       text not null,
  created_at timestamptz not null default now()
);

create table media_posts (
  id         bigint generated always as identity primary key,
  kind       text not null
             check (kind in ('dars_post','special_event','workshop','recap','workshop_video','document','link')),
  title      text not null check (length(btrim(title)) > 0),
  body       text,
  url        text,
  file_id    uuid references files (id) on delete set null,
  event_id   bigint references events (id) on delete set null,
  visibility text not null default 'classified' check (visibility in ('public','classified')),
  created_by uuid references users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table media_post_roles ( -- who may see a classified post
  post_id  bigint not null references media_posts (id) on delete cascade,
  role_key text not null references roles (key),
  primary key (post_id, role_key)
);

create table dars_notes (
  id                bigint generated always as identity primary key,
  topic             text not null,
  spokesperson      text,
  held_on           date not null,
  area_id           bigint references dars_areas (id) on delete set null,
  body              text,
  file_id           uuid references files (id) on delete set null,
  research_paper_id bigint references research_papers (id) on delete set null,
  created_by        uuid references users (id) on delete set null,
  created_at        timestamptz not null default now()
);
```

### Phase 12: notifications

```sql
create table notifications (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references users (id) on delete cascade,
  type       text not null,
  title      text not null,
  body       text,
  data       jsonb not null default '{}',
  dedupe_key text, -- stops a reminder being sent twice
  read_at    timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index notifications_user_idx on notifications (user_id, created_at desc);

create table device_tokens (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references users (id) on delete cascade,
  token        text not null unique,
  last_seen_at timestamptz not null default now()
);
create index device_tokens_user_idx on device_tokens (user_id);
```

## 3. Database roles

| Role | Use | Rights |
|---|---|---|
| `iqamat_owner` | Migrations | Owns all objects |
| `iqamat_api` | API runtime | `SELECT, INSERT, UPDATE, DELETE`; no DDL; no superuser |

First migration, run as `iqamat_owner` (roles and passwords are created outside git):

```sql
grant usage on schema public to iqamat_api;
alter default privileges in schema public
  grant select, insert, update, delete on tables to iqamat_api;
```

## 4. Not designed

| Item | Why |
|---|---|
| Personal to-do list (`todos` in `schema.sql`, MD only) | Not in the PDF `[Q28]` |
