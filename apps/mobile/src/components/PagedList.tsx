import { Fragment, type ReactNode } from 'react';
import { strings } from '@/i18n/en';
import { Body } from './Body';
import { Button } from './Button';
import { Loaded } from './Loaded';

interface PagedListProps<Item> {
  query: {
    data: Item[] | undefined;
    error: unknown;
    isFetching: boolean;
    isFetchingNextPage: boolean;
    hasNextPage: boolean;
    refetch: () => unknown;
    fetchNextPage: () => unknown;
  };
  empty: string;
  children: (item: Item) => ReactNode;
}

export function PagedList<Item extends { id: string }>({ query, empty, children }: PagedListProps<Item>) {
  return (
    <Loaded query={query}>
      {(items) => (
        <>
          {items.length === 0 && <Body>{empty}</Body>}
          {items.map((item) => (
            <Fragment key={item.id}>{children(item)}</Fragment>
          ))}
          {query.hasNextPage && (
            <Button
              kind="link"
              label={strings.common.more}
              onPress={() => void query.fetchNextPage()}
              busy={query.isFetchingNextPage}
            />
          )}
        </>
      )}
    </Loaded>
  );
}
