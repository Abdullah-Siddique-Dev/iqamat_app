import { z } from 'zod';

/** Extra authority the MD can give to one person, on top of the role (prd.md A2, C9). */
export const PERMISSION_KEYS = [
  'approve_users',
  'assign_roles',
  'assign_cards',
  'assign_card_tasks',
  'generate_reports',
  'view_all_members',
] as const;
export const permissionKeySchema = z.enum(PERMISSION_KEYS);
export type PermissionKey = z.infer<typeof permissionKeySchema>;
