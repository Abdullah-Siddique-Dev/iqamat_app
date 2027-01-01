# Phases

`[PROPOSED]`. One phase at a time. A feature is done only per `rules.md` §5. Requirement IDs: `prd.md`. Tables: `database.md`.

"Old rules" = functions in `docs/reference/schema.sql` to read before writing the service. Reference only; they are not ported as SQL.

| # | Phase | Depends on |
|---|---|---|
| 0 | Prerequisites | — |
| 1 | Foundation | 0 |
| 2 | Authentication | 1 |
| 3 | Users, roles, permissions | 2 |
| 4 | Profiles and hierarchy | 3 |
| 5 | Dars areas and events | 4 |
| 6 | Meetings | 4 |
| 7 | Tasks and card tasks | 4, 6 |
| 8 | Personal development | 4 |
| 9 | Dashboards, attendance, statistics | 5, 6, 7, 8 |
| 10 | Research and opportunities | 4, 7 |
| 11 | HR and management | 7, 9, 10 |
| 12 | Notifications and Urdu | 5–11 |
| 13 | Testing and production | all |

## 0. Prerequisites

- PostgreSQL 18 running on the development PC.
- **Done when:** the schema in `database.md` applies to it. **Done 2026-12-31.**

## 1. Foundation

- Requirements: L1.
- Tables: `roles`, `cards`, `dars_areas`, `users`, `files`, `user_credentials`, `departments`, `department_members`; seeds.
- Work: Git repository, workspaces, TypeScript, lint, tests, CI with PostgreSQL 18; Dockerfile built in CI; `.env.example`; API skeleton with health checks; Expo skeleton; database roles; storage spike.
- **Done when:** clean clone starts with documented commands; migrations apply to an empty database; API connects as `iqamat_api`; CI green.

## 2. Authentication

- Requirements: J1, J2, J3, J4, P4.
- Tables: `refresh_tokens`, `email_tokens`.
- Work: register, verify, sign-in, refresh, sign-out, reset, rate limits, MD bootstrap; sign-up, sign-in, verify, waiting screens.
- Old rules: `handle_new_user`, `is_approved`, `current_role_key`.
- **Done when:** sign-up to pending works on a device; rotation, reuse and pending-denial tests pass; Q7, Q36 decided. The picture of J3 follows with file uploads (Oracle Object Storage).

## 3. Users, roles, permissions

- Requirements: J5, J6, R1, R3, CD1, CD2, CD3, CD4, A1, A2, A3, F1, F2, F3, D6.
- Tables: `card_change_requests`, `role_change_requests`, `user_permissions`, `audit_log`.
- Work: actor loading, policy layer, approval queue, roles, cards, permissions, history, account deletion design (Q21).
- Old rules: `approve_user`, `reject_user`, `delete_user`, `set_user_role`, `set_user_card`, `request_card_change`, `decide_card_change`, `request_role_change`, `decide_role_change`, `grant_permission`, `revoke_permission`, `has_permission`, `is_md`, `write_audit`, `search_people`.
- **Done when:** permission matrix passes for 11 roles, allow and deny; audit entries verified; Q12, Q21, Q26 decided. **Done 2027-01-01** except the run on a real Android phone. Of D6, area statistics and member progress follow in Phase 9.

## 4. Profiles and hierarchy

- Requirements: P1, P2, P3, R2, G19, K8, DP1, DP2, DP3, DP4.
- Work: profile edit, picture, area, departments and membership, committee page, contacts.
- Old rules: `place_in_team`, `assign_to_team`, `my_supervisor_id`, `get_my_committee`, `list_committees`, `committee_label_of`, `get_committee_labels`, `assign_area_representative`, `remove_area_representative`, `set_my_area`, `team_before_role_change`, `team_after_role_change`, `rep_after_role_change`, `guard_area_update`.
- **Done when:** team and Representative rules tested, including role changes; card privacy verified (Q13); C4, Q33 decided.

## 5. Dars areas and events

- Requirements: G2, G3, G4, G5, G14, K6, H7, H8, S2.
- Tables: `events`, `event_registrations`, `event_notes`.
- Old rules: `can_post_event`, `create_event`, `update_event`, `cancel_event`, `register_for_event`, `unregister_from_event`, `get_event_registrants`, `get_event_registration_count`.
- **Done when:** posting rules per role tested; registrant contacts hidden from non-organisers; C3, C11 decided. G2 reminders and G3 change notices are delivered in phase 12.

## 6. Meetings

- Requirements: K2, K3, K7, H1, D4, S3.
- Tables: `meetings`, `meeting_participants`, `meeting_concerns`, `meeting_requests`, `meeting_request_invitees`.
- Old rules: `create_meeting`, `update_meeting`, `cancel_meeting`, `respond_to_meeting`, `is_meeting_creator`, `is_meeting_participant`, `request_meeting`, `decide_meeting_request`, `list_meeting_targets`.
- **Done when:** request → decision → meeting works; reschedule resets replies; C5, C14, Q14 decided.

## 7. Tasks and card tasks

- Requirements: T1, T2, T3, T4, CD5, CD6, K5, K10, TR1, TR2, H4, S6.
- Tables: `tasks`, `task_assignees`, `task_files`, `task_submission_files`, `card_tasks`, `card_task_assignees`, `card_task_files`, `card_task_submission_files`.
- Old rules: `create_task`, `update_task`, `cancel_task`, `submit_task`, `review_task`, `decide_task_proposal`, `mark_task_seen`, `can_review_task`, `is_task_creator`, `is_task_assignee`, `get_task_coassignees`, `create_card_task`, `update_card_task`, `cancel_card_task`, `submit_card_task`, `review_card_task`, `mark_card_task_seen`, `can_assign_card_tasks`, `can_review_card_tasks`, `is_card_task_creator`, `is_card_task_assignee`, `get_card_task_coassignees`, `count_card_targets`.
- **Done when:** delegation and proposal chains tested; file access limited to permitted users; C2, Q15, Q27, Q28 decided.

## 8. Personal development

- Requirements: G9, G10, G11.
- Tables: `quran_days`, `namaz_log`, `volunteer_entries`, `tracker_goals`, `goal_templates`.
- Old rules: `set_quran_day`, `set_namaz`, `tracker_day_ok`, `save_goals`, `create_goal_template`, `delete_goal_template`, `start_volunteer_timer`, `stop_volunteer_timer`, `log_volunteer_hours`, `plan_volunteer_hours`, `complete_planned_hours`, `delete_volunteer_entry`, `get_team_progress`.
- **Done when:** own-records-only verified; 30-day window and `Asia/Karachi` day boundaries tested.

## 9. Dashboards, attendance, statistics

- Requirements: G1, G12, G15, K1, H3, D5, S5.
- Tables: `dars_attendance`, `dars_attendance_members`.
- Old rules: `submit_dars_attendance`, `can_see_dars_area`, `get_my_dars_attendance`, `get_stats`.
- **Done when:** scopes per role tested; numbers match seeded data; C6 decided. Public documents (G1) arrive in phase 11, research stats (G15) in phase 10.

## 10. Research and opportunities

- Requirements: G6, G7, G8, G13, G17, T6.
- Tables: `research_topics`, `research_contributions`, `research_messages`, `research_papers`, `research_references`, `opportunities`.
- **Done when:** research flow and two-step approval work end to end. G8 delivery completes in phase 12.

## 11. HR and management

- Requirements: T5, K4, K9, TR3, G16, G18, H2, H5, H6, H9, H10, HR1, HR2, D1, D2, D3, S4.
- Tables: `suggestions`, `committee_applications`, `hiring_suggestions`, `member_reports`, `goals`, `job_pages`, `head_messages`, `media_posts`, `media_post_roles`, `dars_notes`.
- Work: split into sub-features; approve each model before coding.
- **Done when:** each sub-feature meets definition of done; Q29 decided.

## 12. Notifications and Urdu

- Requirements: S1, L2.
- Tables: `notifications`, `device_tokens`.
- Work: in-app and push, scheduled reminders, minimum-version check, RTL.
- **Done when:** recipient scoping tested; no duplicate reminders; Q19 decided.

## 13. Testing and production

- Requirements: PL1.
- Work: regression, permission audit, security review, load check, backup and restore drill, monitoring.
- Account deletion request from a public web page (Google Play requires a way outside the app, checked 2027-01-01).
- Play Store: privacy policy, listing, data-safety form, demo account, closed test. Verify Google's current rules.
- **Done when:** restore proven; no open critical or high issues; release approved; Q16, Q17, Q23, Q35, Q37 decided.
