import { z } from 'zod';

/** Managerial roles. Must match the `roles` table (database/migrations/0002). */
export const ROLE_KEYS = [
  'general_member',
  'committee',
  'hr_member',
  'trainee',
  'representative',
  'research_head',
  'it_head',
  'hr_head',
  'department_head',
  'dg',
  'md',
] as const;

export const roleKeySchema = z.enum(ROLE_KEYS);
export type RoleKey = z.infer<typeof roleKeySchema>;

/** The MD role is never given in the app (prd.md §5). */
export const assignableRoleSchema = roleKeySchema.exclude(['md']);
export type AssignableRole = z.infer<typeof assignableRoleSchema>;
export const ASSIGNABLE_ROLES = assignableRoleSchema.options;
