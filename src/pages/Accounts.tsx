/**
 * Wallets and cards, transfers between them, and each card's statement cycle.
 *
 * @module accounts
 */
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAccounts, useCreateAccount, useUpdateAccount, useTransferFunds, useCreditCardStatements } from '@/hooks/useMoneyData';
import { useAuth } from '@/contexts/AuthContext';
import { formatMoney, formatDayMonth, relativeDayInText } from '@/lib/format';
import { Archive, ArrowLeftRight, Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { preventAccidentalDialogClose } from '@/lib/utils';
import { daysUntil } from '@/lib/upcoming';
import { Rosette } from '@/components/money/art';
import { Empty, IconButton, PageHead } from '@/components/money/parts';
import { CardGridSkeleton } from '@/components/skeletons/primitives';
import type { Account, AccountType, CreditCardStatement } from '@/lib/api';

const TYPE_OPTIONS: { value: AccountType; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank', label: 'Bank account' },
  { value: 'savings', label: 'Savings account' },
  { value: 'card', label: 'Card' },
  { value: 'credit', label: 'Credit card' },
  { value: 'upi', label: 'UPI wallet' },
  { value: 'wallet', label: 'Other wallet' },
];

const TYPE_LABEL = Object.fromEntries(TYPE_OPTIONS.map((t) => [t.value, t.label])) as Record<AccountType, string>;

export default function Accounts() {
  const { data: accounts = [], isLoading } = useAccounts();
  const { data: statements = [] } = useCreditCardStatements();
  const { user } = useAuth();
  const currency = user?.default_currency || 'INR';
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Account | undefined>(undefined);
  const [transferOpen, setTransferOpen] = useState(false);

  const add = () => { setEditing(undefined); setDialogOpen(true); };

  const active = accounts.filter((a) => !a.is_archived);
  const total = active.reduce((s, a) => s + a.current_balance, 0);
  const statementByCard = Object.fromEntries(statements.map((s) => [s.account_id, s]));

  return (
    <>
      <PageHead
        title="Accounts"
        actions={(
          <>
            <IconButton icon={ArrowLeftRight} label="Move money between accounts" onClick={() => setTransferOpen(true)} />
            <IconButton icon={Plus} tone="solid" label="Add an account" onClick={() => add()} />
          </>
        )}
      >
        {formatMoney(total, currency)} in all, after what you owe on cards.
      </PageHead>

      <div className="mo-wrap mo-page">
        {isLoading ? <CardGridSkeleton count={3} /> : active.length === 0 ? (
          <Empty action={<Button onClick={() => add()}>Add an account</Button>}>No accounts yet. Add your bank, your cash or a card to start.</Empty>
        ) : (
          <div className="mo-grid">
            {active.map((a, i) => (a.type === 'credit' ? (
              <PlasticCard key={a.id} account={a} statement={statementByCard[a.id]} onOpen={() => { setEditing(a); setDialogOpen(true); }} />
            ) : (
              <button key={a.id} type="button" className={`mo-bill mo-note-${i % 5}`} aria-label={`Edit ${a.name}, ${formatMoney(a.current_balance, a.currency)}`} onClick={() => { setEditing(a); setDialogOpen(true); }}>
                <Rosette className="mo-bill-rose" />
                <span className="mo-tile-head"><b className="text-lg leading-tight">{a.name}</b><Pencil aria-hidden="true" className="h-5 w-5 shrink-0" /></span>
                <span>{TYPE_LABEL[a.type]}</span>
                <span className="mo-bill-sum">{formatMoney(a.current_balance, a.currency)}</span>
              </button>
            )))}
          </div>
        )}
      </div>

      <AccountDialog open={dialogOpen} onOpenChange={setDialogOpen} account={editing} />
      <TransferDialog open={transferOpen} onOpenChange={setTransferOpen} accounts={active} currency={currency} />
    </>
  );
}

/** A credit card: what is owed, how much of the limit that is, and the bill. */
function PlasticCard({ account: a, statement, onOpen }: { account: Account; statement?: CreditCardStatement; onOpen: () => void }) {
  const owed = Math.max(0, -a.current_balance);
  const used = a.credit_limit ? Math.min(100, Math.round((owed / a.credit_limit) * 100)) : 0;
  return (
    <button type="button" className="mo-bill mo-plastic" aria-label={`Edit ${a.name}, ${formatMoney(owed, a.currency)} owed`} onClick={onOpen}>
      <span className="mo-tile-head"><b className="text-lg leading-tight">{a.name}</b><Pencil aria-hidden="true" className="h-5 w-5 shrink-0" /></span>
      <span>Credit card{a.autopay_enabled && ', pays itself'}</span>
      <span className="mo-bill-sum">{formatMoney(owed, a.currency)} owed</span>
      {a.credit_limit ? (
        <span className="block">
          <span className="mo-limit block"><span style={{ width: `${used}%` }} /></span>
          {formatMoney(a.credit_limit - owed, a.currency)} free of {formatMoney(a.credit_limit, a.currency)}
        </span>
      ) : <span>No limit set</span>}
      <StatementSummary statement={statement} />
    </button>
  );
}

/**
 * The two numbers on a card that are not the same thing: what the closed
 * statement demands by its due date, and what has been swiped since.
 */
function StatementSummary({ statement }: { statement?: CreditCardStatement }) {
  if (!statement) return null;

  if (!statement.statement_day) {
    return (
      <span className="mt-2 block text-sm">Set a statement day to split this into billed and not yet billed.</span>
    );
  }

  const overdue = statement.amount_due > 0 && statement.due_date != null && daysUntil(statement.due_date) < 0;

  return (
    <span className="mt-2 block text-sm">
      {statement.amount_due > 0 ? (
        <span className={`block ${overdue ? 'mo-late' : ''}`}>
          <b>{formatMoney(statement.amount_due, statement.currency)}</b>
          {' '}due {statement.due_date ? relativeDayInText(statement.due_date) : ''}
          {statement.statement_date && <>, {formatDayMonth(statement.statement_date)} statement</>}
        </span>
      ) : (
        <span className="block">
          Nothing billed right now
          {statement.next_statement_date ? `. Next statement ${formatDayMonth(statement.next_statement_date)}.` : '.'}
        </span>
      )}
      {statement.unbilled_spend > 0 && (
        <span className="block">{formatMoney(statement.unbilled_spend, statement.currency)} spent since, on the next bill</span>
      )}
    </span>
  );
}

function AccountDialog({ open, onOpenChange, account }: { open: boolean; onOpenChange: (o: boolean) => void; account?: Account }) {
  const { data: allAccounts = [] } = useAccounts();
  const [name, setName] = useState(account?.name || '');
  const [type, setType] = useState<AccountType>(account?.type || 'bank');
  const [opening, setOpening] = useState(account ? String(account.opening_balance) : '0');
  const [currentBalance, setCurrentBalance] = useState('0');
  const [creditLimit, setCreditLimit] = useState('');
  const [statementDay, setStatementDay] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [autopayEnabled, setAutopayEnabled] = useState(false);
  const [autopayAccountId, setAutopayAccountId] = useState('');
  const createAccount = useCreateAccount();
  const updateAccount = useUpdateAccount();

  useEffect(() => {
    if (!open) return;
    if (account) {
      setName(account.name);
      setType(account.type);
      setOpening(String(account.opening_balance));
      setCurrentBalance(String(account.type === 'credit' ? -account.current_balance : account.current_balance));
      setCreditLimit(account.credit_limit != null ? String(account.credit_limit) : '');
      setStatementDay(account.statement_day != null ? String(account.statement_day) : '');
      setDueDay(account.due_day != null ? String(account.due_day) : '');
      setAutopayEnabled(account.autopay_enabled);
      setAutopayAccountId(account.autopay_account_id || '');
    } else {
      setName(''); setType('bank'); setOpening('0'); setCurrentBalance('0');
      setCreditLimit(''); setStatementDay(''); setDueDay(''); setAutopayEnabled(false); setAutopayAccountId('');
    }
  }, [open, account]);

  const save = async () => {
    if (!name) { toast.error('Name is required'); return; }
    if (type === 'credit' && autopayEnabled && !autopayAccountId) { toast.error('Pick an account to autopay from'); return; }
    const outOfRange = (v: string) => v !== '' && (Number(v) < 1 || Number(v) > 28);
    if (type === 'credit' && (outOfRange(statementDay) || outOfRange(dueDay))) {
      toast.error('Statement and due days must be between 1 and 28');
      return;
    }
    if (type === 'credit' && autopayEnabled && !dueDay) { toast.error('Autopay needs a due day to pay on'); return; }
    const creditFields = type === 'credit' ? {
      credit_limit: creditLimit ? Number(creditLimit) : null,
      statement_day: statementDay ? Number(statementDay) : null,
      due_day: dueDay ? Number(dueDay) : null,
      autopay_enabled: autopayEnabled,
      autopay_account_id: autopayEnabled ? autopayAccountId : null,
    } : {};
    try {
      if (account) {
        const balancePayload = type === 'credit' ? -Number(currentBalance) : Number(currentBalance);
        await updateAccount.mutateAsync({ id: account.id, payload: { name, type, current_balance: balancePayload, ...creditFields } });
      } else {
        await createAccount.mutateAsync({ name, type, opening_balance: Number(opening), current_balance: Number(opening), ...creditFields });
      }
      toast.success(account ? 'Account updated' : 'Account added');
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  const archive = async () => {
    if (!account) return;
    try {
      await updateAccount.mutateAsync({ id: account.id, payload: { is_archived: true } });
      toast.success('Account archived');
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent {...preventAccidentalDialogClose}>
        <DialogHeader><DialogTitle>{account ? 'Edit account' : 'Add account'}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="HDFC Savings" />
          </div>
          <div>
            <Label>Type</Label>
            <Select value={type} onValueChange={(v) => setType(v as AccountType)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {TYPE_OPTIONS.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {!account ? (
            <div>
              <Label>Opening balance</Label>
              <Input type="number" value={opening} onChange={(e) => setOpening(e.target.value)} />
            </div>
          ) : (
            <div>
              <Label>{type === 'credit' ? 'Current amount owed' : 'Current balance'}</Label>
              <Input type="number" value={currentBalance} onChange={(e) => setCurrentBalance(e.target.value)} />
              <p className="mt-1 text-xs text-muted-foreground">
                Corrects the balance directly - use this to match your real-world {type === 'credit' ? 'card statement' : 'account balance'}, it won't create a transaction.
              </p>
            </div>
          )}
          {type === 'credit' && (
            <div className="space-y-4 rounded-lg border border-border p-3">
              <div>
                <Label>Credit limit</Label>
                <Input type="number" value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} placeholder="100000" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Statement (billing) day</Label>
                  <Input type="number" min={1} max={28} value={statementDay} onChange={(e) => setStatementDay(e.target.value)} placeholder="1-28" />
                </div>
                <div>
                  <Label>Payment due day</Label>
                  <Input type="number" min={1} max={28} value={dueDay} onChange={(e) => setDueDay(e.target.value)} placeholder="1-28" />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                The statement day closes a billing cycle: everything spent since the previous statement day is what's due on the payment due day.
                Anything swiped after the statement day goes onto next month's bill instead.
              </p>
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="card-autopay-toggle">Autopay the bill</Label>
                  <p className="text-xs text-muted-foreground">Pays the statement amount from another account on the due day - not the unbilled spend that came after it.</p>
                </div>
                <Switch id="card-autopay-toggle" checked={autopayEnabled} onCheckedChange={setAutopayEnabled} />
              </div>
              {autopayEnabled && (
                <div>
                  <Label>Pay from</Label>
                  <Select value={autopayAccountId} onValueChange={setAutopayAccountId}>
                    <SelectTrigger><SelectValue placeholder="Select account" /></SelectTrigger>
                    <SelectContent>
                      {allAccounts.filter((a) => a.id !== account?.id && a.type !== 'credit').map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          )}
        </div>
        <DialogFooter>
          {account && (
            <Button variant="ghost" className="mr-auto" onClick={archive}>
              <Archive className="mr-2 h-4 w-4" />Archive
            </Button>
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button onClick={save}>Save</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TransferDialog({ open, onOpenChange, accounts, currency }: { open: boolean; onOpenChange: (o: boolean) => void; accounts: Account[]; currency: string }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const transfer = useTransferFunds();

  const submit = async () => {
    if (!from || !to || !amount) { toast.error('Fill in all fields'); return; }
    if (from === to) { toast.error('Pick two different accounts'); return; }
    try {
      const fromName = accounts.find((a) => a.id === from)?.name ?? 'Account';
      const toName = accounts.find((a) => a.id === to)?.name ?? 'Account';
      await transfer.mutateAsync({ from, to, amount: Number(amount), description: `${fromName} > ${toName}` });
      toast.success('Transferred');
      onOpenChange(false);
      setAmount('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent {...preventAccidentalDialogClose}>
        <DialogHeader><DialogTitle>Transfer between accounts</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>From</Label>
            <Select value={from} onValueChange={setFrom}>
              <SelectTrigger><SelectValue placeholder="Select account" /></SelectTrigger>
              <SelectContent>{accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name} · {formatMoney(a.current_balance, currency)}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label>To</Label>
            <Select value={to} onValueChange={setTo}>
              <SelectTrigger><SelectValue placeholder="Select account" /></SelectTrigger>
              <SelectContent>{accounts.filter((a) => a.id !== from).map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label>Amount</Label>
            <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={transfer.isPending}>Transfer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
