/**
 * Every recurring obligation: EMIs with amortisation schedules, subscriptions, and standalone bill reminders.
 *
 * @module loans
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  useLoans, useLoanSchedule, useCreateLoan, useUpdateLoan, useDeleteLoan, usePayLoanInstallment, useAccounts, usePendingLoanPayments,
  useCategories, useRecurringRules, useCreateRecurringRule, useUpdateRecurringRule, useDeleteRecurringRule, usePostRecurringRule,
  useBills, useCreateBill, useUpdateBill, useDeleteBill,
} from '@/hooks/useMoneyData';
import { useAuth } from '@/contexts/AuthContext';
import { formatMoney, formatDate, relativeDayInText, formatCyclePeriod } from '@/lib/format';
import { daysUntil, openCycles, periodSpan } from '@/lib/upcoming';
import { CatchUpButton } from '@/components/CatchUpButton';
import { Check, Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { preventAccidentalDialogClose, cn } from '@/lib/utils';
import { ConfirmDelete } from '@/components/ConfirmDelete';
import { Progress } from '@/components/ui/progress';
import { Empty, IconButton, PageHead } from '@/components/money/parts';
import { LoansSkeleton } from '@/components/skeletons/pages';
import type { Loan, RecurringFrequency, RecurringRule, Bill } from '@/lib/api';

export default function Loans() {
  return (
    <>
      <PageHead title="Dues">Loans, subscriptions and bills, and when each has to be paid.</PageHead>
      <div className="mo-wrap mo-page">
        <Tabs defaultValue="loans">
          <TabsList>
            <TabsTrigger value="loans">Loans</TabsTrigger>
            <TabsTrigger value="recurring">Subscriptions</TabsTrigger>
            <TabsTrigger value="bills">Bills</TabsTrigger>
          </TabsList>
          <TabsContent value="loans" className="mt-5"><LoansTab /></TabsContent>
          <TabsContent value="recurring" className="mt-5"><RecurringTab /></TabsContent>
          <TabsContent value="bills" className="mt-5"><BillsTab /></TabsContent>
        </Tabs>
      </div>
    </>
  );
}

const EVERY: Record<RecurringFrequency, string> = { daily: 'a day', weekly: 'a week', monthly: 'a month', yearly: 'a year' };

/** What a tab adds up to, with its add button. */
function TabHead({ children, label, onAdd }: { children: ReactNode; label: string; onAdd: () => void }) {
  return (
    <div className="mb-4 flex min-h-11 items-center justify-between gap-4">
      <p className="text-lg font-semibold">{children}</p>
      <IconButton icon={Plus} tone="solid" label={label} onClick={onAdd} />
    </div>
  );
}

// --- EMIs & Loans ------------------------------------------------------

function LoansTab() {
  const { user } = useAuth();
  const currency = user?.default_currency || 'INR';
  const { data: loans = [], isLoading } = useLoans();
  const { data: pendingPayments = [] } = usePendingLoanPayments();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Loan | undefined>(undefined);
  const [deleting, setDeleting] = useState<Loan | undefined>(undefined);
  const [expanded, setExpanded] = useState<string | undefined>(undefined);
  const deleteLoan = useDeleteLoan();

  // Earliest pending instalment per loan, so a schedule change is visible on
  // the collapsed card without expanding it.
  const nextDueByLoan = useMemo(() => {
    const map = new Map<string, (typeof pendingPayments)[number]>();
    for (const p of pendingPayments) if (!map.has(p.loan_id)) map.set(p.loan_id, p);
    return map;
  }, [pendingPayments]);
  const { data: accounts = [] } = useAccounts();

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await deleteLoan.mutateAsync(deleting.id);
      toast.success('Loan deleted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
    setDeleting(undefined);
  };

  return (
    <div>
      <TabHead label="Add a loan" onAdd={() => { setEditing(undefined); setOpen(true); }}>
        {loans.length > 0 && `${loans.filter((l) => l.status === 'active').length} running`}
      </TabHead>

      {isLoading ? <LoansSkeleton /> : loans.length === 0 ? (
        <Empty>No loans here. Add one and every instalment is worked out for you.</Empty>
      ) : (
      <div className="mo-stack">
        {loans.map((l) => {
          const nextDue = nextDueByLoan.get(l.id);
          const pending = pendingPayments.filter((p) => p.loan_id === l.id);
          const missed = pending.filter((p) => daysUntil(p.due_date) < 0);
          const owed = missed.reduce((sum, p) => sum + p.principal_component + p.interest_component, 0);
          const paid = Math.max(0, l.tenure_months - pending.length);
          return (
          <article key={l.id} className="mo-tile">
            <div className="mo-tile-head">
              <div className="min-w-0">
                <h2 className="mo-h3">{l.name}</h2>
                <p>{[l.lender_name, `${formatMoney(l.emi_amount, currency)} a month`, l.status !== 'active' && l.status].filter(Boolean).join(', ')}</p>
              </div>
              <div className="mo-tile-acts">
                <IconButton icon={Pencil} label={`Edit ${l.name}`} onClick={() => { setEditing(l); setOpen(true); }} />
                <IconButton icon={Trash2} tone="danger" label={`Delete ${l.name}`} onClick={() => setDeleting(l)} />
              </div>
            </div>
            <Progress value={(paid / Math.max(1, l.tenure_months)) * 100} className="my-2" aria-label={`${paid} of ${l.tenure_months} paid`} />
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
              <div>
                {missed.length > 1 ? (
                  <p className="mo-late font-bold">{missed.length} missed since {formatDate(missed[0].due_date)}, {formatMoney(owed, currency)}</p>
                ) : nextDue ? (
                  <p className={daysUntil(nextDue.due_date) < 0 ? 'mo-late font-bold' : ''}>
                    {daysUntil(nextDue.due_date) < 0 ? 'Was due' : 'Next due'} {relativeDayInText(nextDue.due_date)}, {formatMoney(nextDue.principal_component + nextDue.interest_component, currency)}
                  </p>
                ) : <p>Nothing left to pay.</p>}
                <button type="button" className="mo-link cursor-pointer" aria-expanded={expanded === l.id} onClick={() => setExpanded(expanded === l.id ? undefined : l.id)}>
                  {expanded === l.id ? 'Hide the instalments' : `${paid} of ${l.tenure_months} paid. See them all`}
                </button>
              </div>
              {missed.length > 1 && (
                <CatchUpButton
                  name={l.name} currency={currency} total={owed}
                  payments={missed.map((p) => ({ loanId: l.id, paymentId: p.id }))}
                  span={`EMI ${missed[0].installment_number} to ${missed[missed.length - 1].installment_number}`}
                  account={accounts.find((a) => a.id === l.account_id)?.name}
                />
              )}
            </div>
            {expanded === l.id && <LoanSchedule loanId={l.id} currency={currency} />}
          </article>
          );
        })}
      </div>
      )}

      <NewLoanDialog open={open} onOpenChange={setOpen} loan={editing} />

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{deleting?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>This removes the loan and its entire installment schedule, including paid installments' records (their transactions stay in your history). This can't be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function LoanSchedule({ loanId, currency }: { loanId: string; currency: string }) {
  const { data: schedule = [] } = useLoanSchedule(loanId);
  const payInstallment = usePayLoanInstallment();

  const pay = async (paymentId: string) => {
    try {
      await payInstallment.mutateAsync({ loanId, paymentId });
      toast.success('Installment paid');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  return (
    <ol className="mt-3 max-h-96 overflow-y-auto border-t-2 border-dashed border-[color:var(--mo-line)] pr-1">
      {schedule.map((p) => (
        <li key={p.id} className="flex min-h-12 items-center justify-between gap-3 border-b border-[color:var(--mo-faint)] py-1">
          <span className="min-w-0"><b className="inline-block w-9">{p.installment_number}</b>{formatDate(p.due_date)}</span>
          <span className="flex items-center gap-3">
            <span>{formatMoney(p.principal_component + p.interest_component, currency)}</span>
            {p.status !== 'paid'
              ? <IconButton icon={Check} tone="solid" label={`Mark instalment ${p.installment_number} paid`} onClick={() => pay(p.id)} disabled={payInstallment.isPending} />
              : <span className="mo-good w-[42px] text-center font-bold">Paid</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

function NewLoanDialog({ open, onOpenChange, loan }: { open: boolean; onOpenChange: (o: boolean) => void; loan?: Loan }) {
  const { data: accounts = [] } = useAccounts();
  const { data: schedule = [] } = useLoanSchedule(loan?.id);
  const createLoan = useCreateLoan();
  const updateLoan = useUpdateLoan();
  const isEdit = !!loan;
  const hasPaidInstallments = isEdit && schedule.some((p) => p.status === 'paid');
  const [name, setName] = useState('');
  const [lender, setLender] = useState('');
  const [principal, setPrincipal] = useState('');
  const [rate, setRate] = useState('');
  const [tenure, setTenure] = useState('');
  const [emi, setEmi] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [accountId, setAccountId] = useState('');

  useEffect(() => {
    if (!open) return;
    if (loan) {
      setName(loan.name);
      setLender(loan.lender_name || '');
      setPrincipal(String(loan.principal_amount));
      setRate(String(loan.interest_rate));
      setTenure(String(loan.tenure_months));
      setEmi(String(loan.emi_amount));
      setStartDate(loan.start_date);
      setAccountId(loan.account_id);
    } else {
      setName(''); setLender(''); setPrincipal(''); setRate(''); setTenure(''); setEmi('');
      setStartDate(new Date().toISOString().slice(0, 10)); setAccountId('');
    }
  }, [open, loan]);

  const suggestedEmi = () => {
    const p = Number(principal), r = Number(rate) / 12 / 100, n = Number(tenure);
    if (!p || !n) return;
    const e = r === 0 ? p / n : (p * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
    setEmi(e.toFixed(2));
  };

  const save = async () => {
    if (!name || !principal || !tenure || !emi || !accountId) { toast.error('Fill in all required fields'); return; }
    try {
      if (isEdit) {
        await updateLoan.mutateAsync({
          id: loan!.id,
          payload: {
            name, lender_name: lender || undefined, principal_amount: Number(principal), interest_rate: Number(rate) || 0,
            tenure_months: Number(tenure), emi_amount: Number(emi), start_date: startDate, account_id: accountId,
          },
        });
        toast.success('Loan updated - unpaid installments were recalculated');
      } else {
        await createLoan.mutateAsync({
          name, lender_name: lender || undefined, principal_amount: Number(principal), interest_rate: Number(rate) || 0,
          tenure_months: Number(tenure), emi_amount: Number(emi), start_date: startDate, account_id: accountId,
        });
        toast.success('Loan added with full amortization schedule');
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto" {...preventAccidentalDialogClose}>
        <DialogHeader><DialogTitle>{isEdit ? 'Edit loan / EMI' : 'Add a loan / EMI'}</DialogTitle></DialogHeader>
        {isEdit && <p className="text-xs text-muted-foreground">Changing the amount, rate, tenure, or EMI recalculates every installment that isn't paid yet - already-paid ones are untouched.</p>}
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <Label>Loan name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Phone EMI" />
          </div>
          <div className="col-span-2">
            <Label>Lender (optional)</Label>
            <Input value={lender} onChange={(e) => setLender(e.target.value)} placeholder="Bajaj Finserv" />
          </div>
          <div>
            <Label>Principal amount</Label>
            <Input type="number" value={principal} onChange={(e) => setPrincipal(e.target.value)} />
          </div>
          <div>
            <Label>Annual interest rate %</Label>
            <Input type="number" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="0 if none" />
          </div>
          <div>
            <Label>Tenure (months)</Label>
            <Input type="number" value={tenure} onChange={(e) => setTenure(e.target.value)} />
          </div>
          <div>
            <Label>Start date</Label>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} disabled={hasPaidInstallments} />
            {hasPaidInstallments && <p className="mt-1 text-xs text-muted-foreground">Locked - the schedule already continues from your last paid installment, so this can't move anymore.</p>}
          </div>
          <div className="col-span-2 flex items-end gap-2">
            <div className="flex-1">
              <Label>Monthly EMI amount</Label>
              <Input type="number" value={emi} onChange={(e) => setEmi(e.target.value)} />
            </div>
            <Button type="button" variant="outline" onClick={suggestedEmi}>Suggest</Button>
          </div>
          <div className="col-span-2">
            <Label>Debit from account</Label>
            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger><SelectValue placeholder="Select account" /></SelectTrigger>
              <SelectContent>{accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={createLoan.isPending || updateLoan.isPending}>{isEdit ? 'Save changes' : 'Add loan'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// --- Subscriptions & recurring ------------------------------------------

function RecurringTab() {
  const { user } = useAuth();
  const currency = user?.default_currency || 'INR';
  const { data: rules = [] } = useRecurringRules();
  const updateRule = useUpdateRecurringRule();
  const deleteRule = useDeleteRecurringRule();
  const postRule = usePostRecurringRule();
  const { data: accounts = [] } = useAccounts();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringRule | undefined>(undefined);
  const [deleting, setDeleting] = useState<RecurringRule | undefined>(undefined);
  // Which row is mid-post, so one shared mutation does not disable every row.
  const [posting, setPosting] = useState<string | undefined>(undefined);

  const monthlyTotal = rules
    .filter((r) => r.is_active)
    .reduce((sum, r) => sum + (r.frequency === 'monthly' ? r.amount : r.frequency === 'yearly' ? r.amount / 12 : r.frequency === 'weekly' ? r.amount * 4.33 : r.amount * 30), 0);

  const toggleActive = async (id: string, isActive: boolean) => {
    try {
      await updateRule.mutateAsync({ id, payload: { is_active: !isActive } });
      toast.success(isActive ? 'Paused' : 'Resumed');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  // The cycle travels with the request so the server can reject a stale one.
  const markPaid = async (rule: RecurringRule) => {
    if (posting) return;
    setPosting(rule.id);
    try {
      await postRule.mutateAsync({ id: rule.id, period: rule.next_run_date });
      toast.success(`Marked paid for ${formatCyclePeriod(rule.frequency, rule.next_run_date)} - next cycle scheduled`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setPosting(undefined);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await deleteRule.mutateAsync(deleting.id);
      toast.success('Subscription removed');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
    setDeleting(undefined);
  };

  return (
    <div>
      <TabHead label="Add a subscription" onAdd={() => { setEditing(undefined); setOpen(true); }}>
        {monthlyTotal > 0 && `About ${formatMoney(Math.round(monthlyTotal), currency)} a month across ${rules.filter((r) => r.is_active).length} active`}
      </TabHead>
      {rules.length === 0 && <Empty>No subscriptions yet. Add rent, a phone plan or anything else that comes round again.</Empty>}
      <div className="mo-stack">
        {rules.map((r) => {
          const overdue = r.is_active && daysUntil(r.next_run_date) < 0;
          const missed = r.is_active && !r.auto_post ? openCycles(r).missed : [];
          const behind = missed.length > 1;
          return (
          <article key={r.id} className={cn('mo-tile grid items-center gap-x-6 gap-y-2 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_19rem]', !r.is_active && 'opacity-70')}>
            <div className="min-w-0">
              <h2 className="mo-h3">{r.name}</h2>
              <p>{formatMoney(r.amount, currency)} {EVERY[r.frequency]}{r.auto_post && ', pays itself'}</p>
            </div>
            {/* Which cycle the next payment covers, "Aug 2026", not just a date,
                so it is clear whether a click already registered. */}
            <div className="min-w-0">
              {r.is_active ? (
                <p className={overdue ? 'mo-late font-bold' : ''}>
                  {behind ? `${missed.length} missed, ${periodSpan(r.frequency, missed)}, ${formatMoney(r.amount * missed.length, currency)}`
                    : `${overdue ? 'Was due' : 'Due'} ${relativeDayInText(r.next_run_date)} for ${formatCyclePeriod(r.frequency, r.next_run_date)}`}
                </p>
              ) : <p className="font-bold">Paused</p>}
              {r.last_posted_period && <p className="text-sm">Last paid for {formatCyclePeriod(r.frequency, r.last_posted_period)}</p>}
            </div>
            <div className={cn(!r.is_active || r.auto_post ? '-ml-2' : '', 'flex flex-wrap items-center gap-1 md:ml-0 md:justify-end')}>
              {behind ? (
                <CatchUpButton
                  name={r.name} currency={currency} total={r.amount * missed.length} span={periodSpan(r.frequency, missed)}
                  payments={missed.map((period) => ({ ruleId: r.id, period }))}
                  account={accounts.find((a) => a.id === r.account_id)?.name}
                />
              ) : r.is_active && !r.auto_post && (
                <IconButton icon={Check} tone="solid" label={`Mark ${r.name} paid for ${formatCyclePeriod(r.frequency, r.next_run_date)}`} onClick={() => markPaid(r)} disabled={!!posting} />
              )}
              <IconButton icon={r.is_active ? Pause : Play} label={`${r.is_active ? 'Pause' : 'Resume'} ${r.name}`} onClick={() => toggleActive(r.id, r.is_active)} />
              <IconButton icon={Pencil} label={`Edit ${r.name}`} onClick={() => { setEditing(r); setOpen(true); }} />
              <IconButton icon={Trash2} tone="danger" label={`Delete ${r.name}`} onClick={() => setDeleting(r)} />
            </div>
          </article>
          );
        })}
      </div>

      <RecurringRuleDialog open={open} onOpenChange={setOpen} rule={editing} />

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove "{deleting?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>This stops future auto-posting. Transactions it already created stay in your history.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>Remove</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function RecurringRuleDialog({ open, onOpenChange, rule }: { open: boolean; onOpenChange: (o: boolean) => void; rule?: RecurringRule }) {
  const { data: accounts = [] } = useAccounts();
  const { data: categories = [] } = useCategories('expense');
  const createRule = useCreateRecurringRule();
  const updateRule = useUpdateRecurringRule();
  const isEdit = !!rule;
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [nextRunDate, setNextRunDate] = useState('');
  const [autoPost, setAutoPost] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (rule) {
      setName(rule.name);
      setAmount(String(rule.amount));
      setFrequency(rule.frequency);
      setAccountId(rule.account_id);
      setCategoryId(rule.category_id || '');
      setNextRunDate(rule.next_run_date);
      setAutoPost(rule.auto_post);
    } else {
      setName(''); setAmount(''); setFrequency('monthly'); setAccountId(''); setCategoryId('');
      setNextRunDate(new Date().toISOString().slice(0, 10)); setAutoPost(false);
    }
  }, [open, rule]);

  const save = async () => {
    if (!name || !amount || !accountId) { toast.error('Fill in all fields'); return; }
    try {
      if (isEdit) {
        await updateRule.mutateAsync({
          id: rule!.id,
          payload: { name, amount: Number(amount), frequency, account_id: accountId, category_id: categoryId || null, next_run_date: nextRunDate, auto_post: autoPost },
        });
        toast.success('Subscription updated');
      } else {
        const today = new Date().toISOString().slice(0, 10);
        await createRule.mutateAsync({
          name, amount: Number(amount), frequency, account_id: accountId, category_id: categoryId || undefined,
          start_date: today, next_run_date: nextRunDate || today, type: 'expense', auto_post: autoPost,
        });
        toast.success('Subscription added');
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent {...preventAccidentalDialogClose}>
        <DialogHeader><DialogTitle>{isEdit ? 'Edit subscription' : 'New subscription'}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Netflix" />
          </div>
          <div>
            <Label>Amount</Label>
            <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div>
            <Label>Frequency</Label>
            <Select value={frequency} onValueChange={(v) => setFrequency(v as RecurringFrequency)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="daily">Daily</SelectItem>
                <SelectItem value="weekly">Weekly</SelectItem>
                <SelectItem value="monthly">Monthly</SelectItem>
                <SelectItem value="yearly">Yearly</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Account</Label>
            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger><SelectValue placeholder="Account" /></SelectTrigger>
              <SelectContent>{accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label>Category</Label>
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger><SelectValue placeholder="Category" /></SelectTrigger>
              <SelectContent>{categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="col-span-2">
            <Label>Next due date</Label>
            <Input type="date" value={nextRunDate} onChange={(e) => setNextRunDate(e.target.value)} />
          </div>
          <div className="col-span-2 flex items-center justify-between rounded-lg border border-border p-3">
            <div>
              <Label htmlFor="autopost-toggle">Autopay</Label>
              <p className="text-xs text-muted-foreground">Post automatically and debit the account when due - no manual "mark paid" needed.</p>
            </div>
            <Switch id="autopost-toggle" checked={autoPost} onCheckedChange={setAutoPost} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={createRule.isPending || updateRule.isPending}>{isEdit ? 'Save changes' : 'Add subscription'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// --- Bill reminders -------------------------------------------------------

function BillsTab() {
  const { user } = useAuth();
  const currency = user?.default_currency || 'INR';
  const { data: all = [] } = useBills();
  // What still has to be paid comes first, soonest at the top.
  const bills = [...all].sort((a, b) => Number(a.is_paid) - Number(b.is_paid) || a.due_date.localeCompare(b.due_date));
  const createBill = useCreateBill();
  const updateBill = useUpdateBill();
  const deleteBill = useDeleteBill();
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [editing, setEditing] = useState<Bill | undefined>(undefined);
  const [deleting, setDeleting] = useState<Bill | undefined>(undefined);
  const [editName, setEditName] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editDueDate, setEditDueDate] = useState('');

  const add = async () => {
    if (!name || !amount || !dueDate) { toast.error('Fill in all fields'); return; }
    try {
      await createBill.mutateAsync({ name, amount: Number(amount), due_date: dueDate });
      setName(''); setAmount(''); setDueDate('');
      toast.success('Reminder added');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  const openEdit = (b: Bill) => {
    setEditing(b); setEditName(b.name); setEditAmount(String(b.amount)); setEditDueDate(b.due_date);
  };

  const saveEdit = async () => {
    if (!editing || !editName || !editAmount || !editDueDate) return;
    try {
      await updateBill.mutateAsync({ id: editing.id, payload: { name: editName, amount: Number(editAmount), due_date: editDueDate } });
      toast.success('Reminder updated');
      setEditing(undefined);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  const tick = async (b: Bill) => {
    try {
      await updateBill.mutateAsync({ id: b.id, payload: { is_paid: true } });
      toast.success(`${b.name} is ticked off`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  return (
    <div className="mo-stack">
      <form className="mo-tile grid grid-cols-2 items-end gap-3 md:grid-cols-[minmax(0,1fr)_10rem_12rem_auto]" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <div className="col-span-2 md:col-span-1"><Label htmlFor="bill-name">Bill</Label><Input id="bill-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Electricity" /></div>
        <div><Label htmlFor="bill-amount">Amount</Label><Input id="bill-amount" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
        <div><Label htmlFor="bill-due">Due on</Label><Input id="bill-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></div>
        <Button type="submit" className="col-span-2 min-h-12 md:col-span-1" disabled={createBill.isPending}><Plus />Add</Button>
      </form>
      {bills.length === 0 ? <Empty>No bills to remember. Add one above and it shows on your home page before it is due.</Empty> : (
        <div className="mo-tile">
          {bills.map((b) => (
            <div key={b.id} className={cn('mo-entry', b.is_paid && 'opacity-70')}>
              <div className="min-w-0">
                <p className="mo-entry-what">{b.name}</p>
                <p className={!b.is_paid && daysUntil(b.due_date) < 0 ? 'mo-late font-bold' : ''}>{b.is_paid ? 'Paid' : daysUntil(b.due_date) < 0 ? 'Was due' : 'Due'} {b.is_paid ? '' : relativeDayInText(b.due_date)}</p>
              </div>
              <span className="mo-entry-sum">{formatMoney(b.amount, currency)}</span>
              <div className="mo-entry-acts">
                {!b.is_paid && <IconButton icon={Check} tone="solid" label={`Tick off ${b.name}. Your balance does not change.`} onClick={() => tick(b)} />}
                <IconButton icon={Pencil} label={`Edit ${b.name}`} onClick={() => openEdit(b)} />
                <IconButton icon={Trash2} tone="danger" label={`Delete ${b.name}`} onClick={() => setDeleting(b)} />
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDelete open={!!deleting} onClose={() => setDeleting(undefined)} title={`Delete "${deleting?.name}"?`} onConfirm={() => deleteBill.mutateAsync(deleting!.id)}>
        The reminder is removed.
      </ConfirmDelete>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(undefined)}>
        <DialogContent {...preventAccidentalDialogClose}>
          <DialogHeader><DialogTitle>Edit reminder</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Name</Label>
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
            </div>
            <div>
              <Label>Amount</Label>
              <Input type="number" value={editAmount} onChange={(e) => setEditAmount(e.target.value)} />
            </div>
            <div>
              <Label>Due date</Label>
              <Input type="date" value={editDueDate} onChange={(e) => setEditDueDate(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(undefined)}>Cancel</Button>
            <Button onClick={saveEdit}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
