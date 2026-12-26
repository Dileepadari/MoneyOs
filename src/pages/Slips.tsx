/**
 * Payments read from bank, card and wallet messages, waiting for a yes.
 *
 * What was confirmed before comes filled in and goes in with one tap. The rest
 * asks for an account and a category once, and is remembered.
 *
 * @module slips
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Pencil, Plus, Split, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Empty, IconButton, PageHead } from '@/components/money/parts';
import { NotLoaded } from '@/components/LoadGuard';
import { ListSkeleton } from '@/components/skeletons/primitives';
import { TransactionDialog } from '@/components/transactions/TransactionDialog';
import { useAccounts, useCaptured, useCapturedActions, useCaptureSources, useCategories } from '@/hooks/useMoneyData';
import { formatDateTime, formatMoney } from '@/lib/format';
import { bankName, entryFrom, startingChoice, whatIsMissing, type Choice } from '@/lib/slips';
import { cn } from '@/lib/utils';
import type { CapturedPayment, TransactionType } from '@/lib/api';

const PAGE = 24;
const said = (err: unknown) => toast.error(err instanceof Error ? err.message : 'Something went wrong');

export default function Slips() {
  const { data, isLoading, isError, refetch } = useCaptured();
  const { data: sources = [] } = useCaptureSources();
  const { add, ignore } = useCapturedActions();
  const [adding, setAdding] = useState(false);
  const [writing, setWriting] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const end = useRef<HTMLDivElement>(null);
  const waiting = data?.waiting ?? [], unread = data?.unread ?? [];
  const ready = waiting.filter((p) => p.ready);
  const more = waiting.length > shown;
  const filled = waiting.filter(isFilled).slice(0, shown);
  const asking = waiting.filter((p) => !isFilled(p)).slice(0, Math.max(0, shown - filled.length));

  useEffect(() => {
    if (!end.current || !more) return;
    const seen = new IntersectionObserver(([e]) => e.isIntersecting && setShown((n) => n + PAGE), { rootMargin: '400px' });
    seen.observe(end.current);
    return () => seen.disconnect();
  }, [more, shown]);

  const addReady = async () => {
    setAdding(true);
    let done = 0;
    try {
      // One after the other: each one changes a balance.
      for (const p of ready) { await add.mutateAsync({ payment: p, entry: entryFrom(p, startingChoice(p)) }); done++; }
      toast.success(`${done} added`);
    } catch (err) {
      said(err);
    }
    setAdding(false);
  };

  return (
    <>
      <PageHead title="To check" actions={ready.length > 1 && <Button onClick={addReady} disabled={adding}>{adding ? 'Adding' : `Add the ${ready.length} you know`}</Button>}>
        Payments read from your messages. Nothing counts until you say so.
      </PageHead>
      <div className="mo-wrap mo-page mo-stack">
        {isLoading && <ListSkeleton count={4} withBadge={false} />}
        {isError && !data && <NotLoaded onRetry={() => void refetch()} />}
        {data && !waiting.length && !unread.length && (sources.length
          ? <Empty>Nothing to check. The next payment your bank tells you about shows up here.</Empty>
          : <Empty action={<Button asChild><Link to="/settings#messages">Set it up</Link></Button>}>Let your phone or your mailbox send in what the bank says, and payments show up here on their own.</Empty>)}

        {([['Filled in for you', filled], ['Need a word from you', asking]] as const).map(([title, list]) => list.length > 0 && (
          <section key={title} aria-label={title}>
            {filled.length > 0 && asking.length > 0 && <h2 className="mo-h3 mb-3">{title}</h2>}
            <div className="mo-slips">{list.map((p) => <Slip key={p.id} payment={p} busy={adding} />)}</div>
          </section>
        ))}
        {more && <div ref={end} className="h-px" />}

        {unread.length > 0 && (
          <section aria-labelledby="unread-title">
            <div className="mo-section-head">
              <h2 id="unread-title" className="mo-h3">Could not read these</h2>
              <p>Money is mentioned, but not what happened to it.</p>
            </div>
            {unread.map((m) => (
              <div key={m.id} className="mo-entry">
                <div className="min-w-0">
                  <p className="whitespace-pre-line [overflow-wrap:anywhere]">{m.body}</p>
                  <p className="text-sm">{formatDateTime(m.happened_at)}, {m.seen_in.join(', ')}</p>
                </div>
                <span />
                <div className="mo-entry-acts">
                  <IconButton icon={Plus} label="Write it as an entry" onClick={() => setWriting(true)} />
                  <IconButton icon={X} label="Not needed" onClick={() => ignore.mutate(m.id, { onError: said })} />
                </div>
              </div>
            ))}
          </section>
        )}
      </div>
      {writing && <TransactionDialog open onOpenChange={setWriting} />}
    </>
  );
}

/** Nothing left to choose, so one line says it all. The pencil opens the rest. */
const isFilled = (p: CapturedPayment) => {
  const c = startingChoice(p);
  return !whatIsMissing(p, c) && (c.type === 'transfer' || !!c.category_id);
};

const KINDS: { value: TransactionType; label: string }[] = [
  { value: 'expense', label: 'Spent' }, { value: 'income', label: 'Came in' }, { value: 'transfer', label: 'Moved' },
];

function Slip({ payment: p, busy }: { payment: CapturedPayment; busy: boolean }) {
  const { data: accounts = [] } = useAccounts();
  const { data: categories = [] } = useCategories();
  const { add, sameAs, ignore, split } = useCapturedActions();
  const [choice, setChoice] = useState<Choice>(() => startingChoice(p));
  const [open, setOpen] = useState(() => !isFilled(p));
  const suggested = JSON.stringify(p.suggest);
  // A yes on one Swiggy fills in the others, unless this one is being changed by hand.
  const touched = useRef(false);
  useEffect(() => { if (!touched.current) { setChoice(startingChoice(p)); setOpen(!isFilled(p)); } }, [suggested, p.ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const live = useMemo(() => accounts.filter((a) => !a.is_archived), [accounts]);
  const name = (id: string) => accounts.find((a) => a.id === id)?.name;
  const set = (change: Partial<Choice>) => { touched.current = true; setChoice((c) => ({ ...c, ...change })); };
  const working = busy || add.isPending || sameAs.isPending || ignore.isPending || split.isPending;
  const missing = whatIsMissing(p, choice);
  const what = choice.description || p.party || 'Payment';
  const inr = p.currency === 'INR';

  const yes = () => {
    if (missing) { setOpen(true); toast.error(missing); return; }
    add.mutate({ payment: p, entry: entryFrom(p, choice) }, { onError: said });
  };
  const accountPicker = (label: string, value: string, key: string | null, change: (v: string) => void, wide = false) => (
    <label className={wide ? 'is-wide' : undefined}>{label}
      <Select value={value} onValueChange={change}>
        <SelectTrigger aria-label={`${label}, ${what}`}><SelectValue placeholder={bankName(key) ?? 'Pick one'} /></SelectTrigger>
        <SelectContent>{live.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent>
      </Select>
    </label>
  );

  return (
    <article className={cn('mo-slip', choice.type === 'income' && 'mo-slip-in', choice.type === 'transfer' && 'mo-slip-move')} aria-label={what}>
      <div className="mo-slip-top">
        <div>
          <h2 className="mo-slip-what">{what}</h2>
          <p className="text-sm">{formatDateTime(p.happened_at)}</p>
        </div>
        <p className={cn('mo-slip-sum', choice.type === 'income' && 'mo-good', choice.type === 'expense' && 'mo-late')}>
          {choice.type === 'income' ? '+' : choice.type === 'expense' ? '-' : ''}{formatMoney(p.amount, p.currency)}
        </p>
      </div>

      {open ? (
        <>
          {p.body && <p className="mo-slip-said">{p.body.replace(/\s*\n\s*/g, ', ')}</p>}
          <div className="mo-slip-form">
            <label className="is-wide">What for
              <Input value={choice.description} onChange={(e) => set({ description: e.target.value })} />
            </label>
            {!inr && <label className="is-wide">In rupees
              <Input type="number" inputMode="decimal" min="0" value={choice.amount} onChange={(e) => set({ amount: e.target.value })} />
            </label>}
            <label className={choice.type === 'transfer' ? 'is-wide' : undefined}>Kind
              <Select value={choice.type} onValueChange={(v) => set({ type: v as TransactionType, category_id: '' })}>
                <SelectTrigger aria-label={`Kind, ${what}`}><SelectValue /></SelectTrigger>
                <SelectContent>{KINDS.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
              </Select>
            </label>
            {accountPicker(choice.type === 'income' ? 'Into' : 'From', choice.account_id, choice.type === 'income' ? p.to_key : p.from_key, (v) => set({ account_id: v }))}
            {choice.type === 'transfer'
              ? accountPicker('To', choice.transfer_to_account_id, p.to_key, (v) => set({ transfer_to_account_id: v }))
              : <label className="is-wide">Category
                <Select value={choice.category_id} onValueChange={(v) => set({ category_id: v })}>
                  <SelectTrigger aria-label={`Category, ${what}`}><SelectValue placeholder="Pick one" /></SelectTrigger>
                  <SelectContent>{categories.filter((c) => c.kind === choice.type).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                </Select>
              </label>}
          </div>
        </>
      ) : (
        <p>{choice.type === 'transfer'
          ? `${name(choice.account_id)} to ${name(choice.transfer_to_account_id)}`
          : [name(choice.account_id), categories.find((c) => c.id === choice.category_id)?.name].filter(Boolean).join(', ')}</p>
      )}

      {p.fix && <p className="mo-slip-note">The first half is already written as an entry. This turns it into one transfer.</p>}
      {p.maybe && (
        <div className="mo-slip-note">
          <span>You wrote {p.maybe.description ? `“${p.maybe.description}”` : 'an entry'} for the same sum on {formatDateTime(p.maybe.occurred_at).split(',')[0]}.</span>
          <Button size="sm" variant="outline" disabled={working} onClick={() => sameAs.mutate({ id: p.id, entry: p.maybe!.id }, { onError: said })}>Same one</Button>
        </div>
      )}
      <div className="mo-slip-foot">
        <Button onClick={yes} disabled={working}><Check aria-hidden="true" className="h-4 w-4" />{p.fix ? 'Make it one' : 'Add'}</Button>
        {p.paired && <IconButton icon={Split} label={`${what} is two payments, not one`} disabled={working} onClick={() => split.mutate(p.id, { onError: said })} />}
        {!open && <IconButton icon={Pencil} label={`Change ${what}`} disabled={working} onClick={() => { touched.current = true; setOpen(true); }} />}
        <IconButton icon={X} label={`Leave out ${what}`} disabled={working} onClick={() => ignore.mutate(p.id, { onError: said })} />
      </div>
    </article>
  );
}
