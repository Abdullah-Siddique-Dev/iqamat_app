import {
  type ApproveUser,
  type AssignableRole,
  type CardDecision,
  cardRequestsResponseSchema,
  deletionRequestResponseSchema,
  type EditCard,
  historyResponseSchema,
  myCardResponseSchema,
  overviewResponseSchema,
  peopleResponseSchema,
  type PermissionKey,
  personResponseSchema,
  type RoleKey,
  type RoleRequestInput,
  roleRequestsResponseSchema,
  type UserStatus,
} from '@iqamat/contracts';
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { request } from './client';

function useData<Data>(path: string, schema: z.ZodType<{ data: Data }>) {
  return useQuery({ queryKey: [path], queryFn: async ({ signal }) => (await request(path, schema, { signal })).data });
}
export const useOverview = () => useData('/overview', overviewResponseSchema);
export const usePerson = (id: string) => useData(`/users/${encodeURIComponent(id)}`, personResponseSchema);
export const useMyCard = () => useData('/me/card', myCardResponseSchema);
export const useDeletionRequest = () => useData('/me/deletion-request', deletionRequestResponseSchema);
export const useCardRequests = () => useData('/card-change-requests', cardRequestsResponseSchema);
export const useRoleRequests = () => useData('/role-change-requests', roleRequestsResponseSchema);

function usePages<Item>(
  path: string,
  query: Record<string, string>,
  schema: z.ZodType<{ data: Item[]; meta: { nextCursor: string | null } }>,
) {
  return useInfiniteQuery({
    queryKey: [path, query],
    queryFn: ({ signal, pageParam }) => {
      const all = pageParam === null ? query : { ...query, cursor: pageParam };
      const text = Object.entries(all).map(([key, value]) => `${key}=${encodeURIComponent(value)}`);
      return request(text.length ? `${path}?${text.join('&')}` : path, schema, { signal });
    },
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.meta.nextCursor,
    select: ({ pages }) => pages.flatMap((page) => page.data),
    placeholderData: keepPreviousData,
  });
}
export interface PeopleQuery {
  status: UserStatus;
  search?: string;
  roleKey?: RoleKey;
  deletionRequested?: 'true';
}
export const usePeople = ({ status, search, roleKey, deletionRequested }: PeopleQuery) =>
  usePages(
    '/users',
    { status, ...(search && { search }), ...(roleKey && { roleKey }), ...(deletionRequested && { deletionRequested }) },
    peopleResponseSchema,
  );
export const useHistory = () => usePages('/audit-log', {}, historyResponseSchema);

interface Change {
  method: 'POST' | 'PUT' | 'DELETE';
  path: string;
  body?: unknown;
}
/** One decision can move counts, lists and the person at once, so everything on screen is read again. */
function useChange<Input>(toChange: (input: Input) => Change) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input) => {
      const { path, ...options } = toChange(input);
      return request(path, z.unknown(), options);
    },
    onSettled: () => void queryClient.invalidateQueries(),
  });
}
export const useApprove = (id: string) =>
  useChange((body: ApproveUser) => ({ method: 'POST', path: `/users/${id}/approve`, body }));
export const useReject = (id: string) => useChange<void>(() => ({ method: 'POST', path: `/users/${id}/reject` }));
export const useDeletePerson = (id: string) => useChange<void>(() => ({ method: 'DELETE', path: `/users/${id}` }));
export const useSetRole = (id: string) =>
  useChange((roleKey: AssignableRole) => ({ method: 'PUT', path: `/users/${id}/role`, body: { roleKey } }));
export const useSetCard = (id: string) =>
  useChange((cardId: number) => ({ method: 'PUT', path: `/users/${id}/card`, body: { cardId } }));
export const useSetPermission = (id: string) =>
  useChange(({ key, granted }: { key: PermissionKey; granted: boolean }) => ({
    method: granted ? 'PUT' : 'DELETE',
    path: `/users/${id}/permissions/${key}`,
  }));
export const useRequestRole = () =>
  useChange((body: RoleRequestInput) => ({ method: 'POST', path: '/role-change-requests', body }));
export const useDecideRole = () =>
  useChange(({ id, approve }: { id: string; approve: boolean }) => ({
    method: 'POST',
    path: `/role-change-requests/${id}/decision`,
    body: { approve },
  }));
export const useRequestCard = () =>
  useChange((cardId: number) => ({ method: 'POST', path: '/card-change-requests', body: { cardId } }));
export const useDecideCard = () =>
  useChange(({ id, ...body }: { id: string } & CardDecision) => ({
    method: 'POST',
    path: `/card-change-requests/${id}/decision`,
    body,
  }));
export const useEditCard = (id: number) =>
  useChange((body: EditCard) => ({ method: 'PUT', path: `/cards/${id}`, body }));
export const useAskDeletion = () =>
  useChange((wanted: boolean) => ({ method: wanted ? 'PUT' : 'DELETE', path: '/me/deletion-request' }));
