import {
  cardOptionsResponseSchema,
  type EmailOnly,
  meResponseSchema,
  type ResetPassword,
  type Session,
  sessionResponseSchema,
  type SignIn,
  type SignUp,
  type VerifyEmail,
} from '@iqamat/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { session } from '@/session/session';
import { publicRequest, request } from './client';

export const ME = ['me'];
const nothing = z.unknown();

/** The signed-in person. `pending` people are asked about again, so approval shows without a restart. */
export function useMe(enabled: boolean) {
  return useQuery({
    queryKey: ME,
    queryFn: async ({ signal }) => (await request('/me', meResponseSchema, { signal })).data,
    enabled,
    refetchInterval: ({ state }) => (state.data?.status === 'pending' ? 60_000 : false),
  });
}

export function useCardOptions() {
  return useQuery({
    queryKey: ['card-options'],
    queryFn: async ({ signal }) => (await publicRequest('/auth/card-options', cardOptionsResponseSchema, { signal })).data,
  });
}

function useOpenSession<Input>(path: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: Input): Promise<Session> =>
      (await publicRequest(path, sessionResponseSchema, { method: 'POST', body })).data,
    onSuccess: async ({ user, ...tokens }) => {
      queryClient.setQueryData(ME, user);
      await session.start(tokens);
    },
  });
}
export const useSignIn = () => useOpenSession<SignIn>('/auth/sign-in');
export const useVerifyEmail = () => useOpenSession<VerifyEmail>('/auth/verify-email');

const usePost = <Input>(path: string) =>
  useMutation({ mutationFn: (body: Input) => publicRequest(path, nothing, { method: 'POST', body }) });
export const useSignUp = () => usePost<SignUp>('/auth/sign-up');
export const useResendCode = () => usePost<EmailOnly>('/auth/verify-email/resend');
export const useRequestReset = () => usePost<EmailOnly>('/auth/password-reset');
export const useResetPassword = () => usePost<ResetPassword>('/auth/password-reset/confirm');
