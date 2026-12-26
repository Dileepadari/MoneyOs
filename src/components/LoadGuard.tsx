/**
 * Stands in front of a page whose data could not be read.
 *
 * Without it a page falls back to its empty state, and "No budgets yet" is a
 * frightening thing to read when the server is only having a bad minute.
 *
 * @module load-guard
 */
import { useSyncExternalStore, type ReactNode } from 'react';
import { notifyManager, useQueryClient, type Query } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Empty } from '@/components/money/parts';

// Each of these fills in one part of a page, so a failure there does not hide the rest.
const EXTRAS = ['credit-card-statements', 'loan-schedule', 'captured', 'capture-sources'];

const failed = (q: Query) =>
  q.isActive() && q.state.status === 'error' && q.state.data === undefined && !EXTRAS.includes(String(q.queryKey[0]));

/** @public */
export function NotLoaded({ onRetry }: { onRetry: () => void }) {
  return (
    <Empty action={<Button onClick={onRetry}>Try again</Button>}>
      MoneyOS could not reach the server. Nothing is lost, it just could not be read.
    </Empty>
  );
}

/** Keeps the page mounted but hidden, so its own queries are the ones retried. @public */
export function LoadGuard({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const cache = client.getQueryCache();
  const broken = useSyncExternalStore(
    (onChange) => cache.subscribe(notifyManager.batchCalls(onChange)),
    () => cache.getAll().some(failed),
  );
  return (
    <>
      {broken && <div className="mo-wrap mo-page"><NotLoaded onRetry={() => void client.refetchQueries({ predicate: failed })} /></div>}
      <div hidden={broken}>{children}</div>
    </>
  );
}
