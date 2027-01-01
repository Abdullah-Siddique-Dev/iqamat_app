-- Up Migration

-- The API account may read and write rows, never change the schema.
grant usage on schema public to iqamat_api;
alter default privileges in schema public
  grant select, insert, update, delete on tables to iqamat_api;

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
