-- Up Migration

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
