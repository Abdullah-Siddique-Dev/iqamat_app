import { z } from 'zod';
import { pageResponseSchema } from './pages';
import { permissionKeySchema } from './permissions';
import { assignableRoleSchema, roleKeySchema } from './roles';

export const USER_STATUSES = ['pending', 'approved', 'rejected'] as const;
export const userStatusSchema = z.enum(USER_STATUSES);
export type UserStatus = z.infer<typeof userStatusSchema>;

/** What the signed-in person may do. Decided by the API; the app only shows or hides. */
export const abilitiesSchema = z.object({
  listMembers: z.boolean(),
  decideSignUps: z.boolean(),
  setRoles: z.boolean(),
  setCards: z.boolean(),
  requestRoleChanges: z.boolean(),
  decideRoleRequests: z.boolean(),
  renameCards: z.boolean(),
  viewHistory: z.boolean(),
  deleteUsers: z.boolean(),
});
export type Abilities = z.infer<typeof abilitiesSchema>;

/** The signed-in person, as they see themselves. */
export const meSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  fullName: z.string(),
  status: userStatusSchema,
  roleKey: roleKeySchema.nullable(),
  can: abilitiesSchema,
});
export type Me = z.infer<typeof meSchema>;
export const meResponseSchema = z.object({ data: meSchema });

export const deletionRequestSchema = z.object({ requestedAt: z.string().nullable() });
export const deletionRequestResponseSchema = z.object({ data: deletionRequestSchema });

export const personSummarySchema = z.object({
  id: z.uuid(),
  fullName: z.string(),
  status: userStatusSchema,
  roleKey: roleKeySchema.nullable(),
  /** The card held, or the one asked for at sign-up. */
  cardName: z.string().nullable(),
});
export type PersonSummary = z.infer<typeof personSummarySchema>;
export const peopleResponseSchema = pageResponseSchema(personSummarySchema);

export const personSchema = personSummarySchema.extend({
  cardId: z.number().int().nullable(),
  requestedCardId: z.number().int().nullable(),
  createdAt: z.string(),
  /** Only for those who decide sign-ups. */
  email: z.string().nullable(),
  /** Only for the MD. */
  permissions: z.array(permissionKeySchema).nullable(),
  deletionRequestedAt: z.string().nullable(),
  can: z.object({
    decideSignUp: z.boolean(),
    setRole: z.boolean(),
    requestRole: z.boolean(),
    setCard: z.boolean(),
    setPermissions: z.boolean(),
    delete: z.boolean(),
  }),
});
export type Person = z.infer<typeof personSchema>;
export const personResponseSchema = z.object({ data: personSchema });

export const approveUserSchema = z.object({ roleKey: assignableRoleSchema, cardId: z.number().int() });
export type ApproveUser = z.infer<typeof approveUserSchema>;
export const setRoleSchema = z.object({ roleKey: assignableRoleSchema });
export const setCardSchema = z.object({ cardId: z.number().int() });

export const roleRequestInputSchema = z.object({ userId: z.uuid(), roleKey: assignableRoleSchema });
export type RoleRequestInput = z.infer<typeof roleRequestInputSchema>;

export const REQUEST_STATUSES = ['pending', 'approved', 'rejected'] as const;
export const requestStatusSchema = z.enum(REQUEST_STATUSES);

export const roleRequestSchema = z.object({
  id: z.string(),
  personName: z.string(),
  currentRole: roleKeySchema.nullable(),
  /** `general_member` when the request is to remove the role. */
  requestedRole: roleKeySchema,
  requestedByName: z.string().nullable(),
  status: requestStatusSchema,
  createdAt: z.string(),
});
export type RoleRequest = z.infer<typeof roleRequestSchema>;
export const roleRequestsResponseSchema = z.object({ data: z.array(roleRequestSchema) });

export const decisionSchema = z.object({ approve: z.boolean() });

/** How much waits for the signed-in person. Null where they have no say. */
export const overviewSchema = z.object({
  signUps: z.number().nullable(),
  cardRequests: z.number().nullable(),
  roleRequests: z.number().nullable(),
  deletionRequests: z.number().nullable(),
});
export type Overview = z.infer<typeof overviewSchema>;
export const overviewResponseSchema = z.object({ data: overviewSchema });
