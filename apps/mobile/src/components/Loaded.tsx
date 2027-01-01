import type { ReactNode } from 'react';
import { ActivityIndicator } from 'react-native';
import { errorText } from '@/api/errorText';
import { strings } from '@/i18n/en';
import { colors } from '@/theme/theme';
import { Button } from './Button';
import { Notice } from './Notice';

interface LoadedProps<Data> {
  query: { data: Data | undefined; error: unknown; isFetching: boolean; refetch: () => unknown };
  children: (data: Data) => ReactNode;
}

/** The loading, failed and denied states every screen needs. Old data stays visible when a refresh fails. */
export function Loaded<Data>({ query, children }: LoadedProps<Data>) {
  if (query.data === undefined && !query.error) {
    return <ActivityIndicator accessibilityLabel={strings.common.loading} color={colors.primary} size="large" />;
  }
  return (
    <>
      {query.error !== null && (
        <>
          <Notice kind="error" text={errorText(query.error)} />
          <Button kind="link" label={strings.common.retry} onPress={() => void query.refetch()} busy={query.isFetching} />
        </>
      )}
      {query.data !== undefined && children(query.data)}
    </>
  );
}
