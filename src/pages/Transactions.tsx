/**
 * The full ledger, with search and filters by type, account and category.
 *
 * @module transactions
 */
import { useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useAccounts, useCategories, useDeleteTransaction, useTransactions } from '@/hooks/useMoneyData';
import { useAuth } from '@/contexts/AuthContext';
import { formatMoney, formatDateTime } from '@/lib/format';
import { Search, Trash2, Pencil } from 'lucide-react';
import { TransactionDialog } from '@/components/transactions/TransactionDialog';
import { Empty, IconButton, PageHead, ReceiptPaper } from '@/components/money/parts';
import { byDay } from '@/lib/story';
import { ListSkeleton } from '@/components/skeletons/primitives';
import { toast } from 'sonner';
import type { Transaction } from '@/lib/api';

export default function TransactionsPage() {
  const { user } = useAuth();
  const currency = user?.default_currency || 'INR';
  const [search, setSearch] = useState('');
  const [accountFilter, setAccountFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | undefined>(undefined);
  const [deletingTx, setDeletingTx] = useState<Transaction | undefined>(undefined);

  const { data: accounts = [] } = useAccounts();
  const { data: categories = [] } = useCategories();
  const { data: transactions = [], isLoading } = useTransactions({
    account_id: accountFilter !== 'all' ? accountFilter : undefined,
    category_id: categoryFilter !== 'all' ? categoryFilter : undefined,
    type: typeFilter !== 'all' ? (typeFilter as Transaction['type']) : undefined,
    search: search || undefined,
    limit: 200,
  });
  const deleteTx = useDeleteTransaction();

  const accountName = useMemo(() => Object.fromEntries(accounts.map((a) => [a.id, a.name])), [accounts]);
  const categoryName = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c.name])), [categories]);

  const days = useMemo(() => byDay(transactions), [transactions]);

  const confirmDelete = async () => {
    if (!deletingTx) return;
    try {
      await deleteTx.mutateAsync(deletingTx.id);
      toast.success('Transaction deleted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
    setDeletingTx(undefined);
  };

  return (
    <>
      <PageHead title="Entries">
        Everything that came in, went out or moved.
      </PageHead>
      <div className="mo-wrap mo-page mo-stack">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-[minmax(0,1fr)_11rem_13rem_13rem]">
        <div className="relative col-span-2 lg:col-span-1">
          <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search entries" placeholder="Search" className="pl-10" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger aria-label="Type" className="col-span-2 sm:col-span-1 lg:col-span-1"><SelectValue placeholder="Type" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            <SelectItem value="expense">Expense</SelectItem>
            <SelectItem value="income">Income</SelectItem>
            <SelectItem value="transfer">Transfer</SelectItem>
          </SelectContent>
        </Select>
        <Select value={accountFilter} onValueChange={setAccountFilter}>
          <SelectTrigger aria-label="Account"><SelectValue placeholder="Account" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All accounts</SelectItem>
            {accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger aria-label="Category"><SelectValue placeholder="Category" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {isLoading && <ListSkeleton count={6} withBadge={false} />}
      {!isLoading && days.length === 0 && (
        <Empty>{search || accountFilter !== 'all' || categoryFilter !== 'all' || typeFilter !== 'all' ? 'No entries match. Try fewer filters.' : 'No entries yet. Press + to write your first one.'}</Empty>
      )}

      {!isLoading && days.map(({ day, items, spent }) => (
        <ReceiptPaper key={day}>
          <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-4 border-b-2 border-dashed border-[color:var(--mo-line)] pb-2">
            <h2 className="mo-h3">{new Date(`${day}T00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
            {spent > 0 && <p className="font-semibold">{formatMoney(spent, currency)} spent</p>}
          </div>
          {items.map((t) => {
            const name = t.description || (t.type === 'transfer' ? 'Transfer' : 'No description');
            return (
              <div key={t.id} className="mo-entry">
                <div className="min-w-0">
                  <p className="mo-entry-what">{name}</p>
                  <p className="text-sm">
                    {[
                      accountName[t.account_id],
                      t.transfer_to_account_id && `to ${accountName[t.transfer_to_account_id] ?? 'another account'}`,
                      formatDateTime(t.occurred_at).split(',').slice(1).join(',').trim(),
                      t.category_id && categoryName[t.category_id],
                      ...(t.tags ?? []),
                    ].filter(Boolean).join(', ')}
                    {t.is_group_expense && <span className="mo-tag ml-2">Group</span>}
                  </p>
                </div>
                <span className={`mo-entry-sum ${t.type === 'income' ? 'mo-good' : t.type === 'expense' ? 'mo-late' : ''}`}>
                  {t.type === 'income' ? '+' : t.type === 'expense' ? '-' : ''}{formatMoney(t.amount, currency)}
                </span>
                <div className="mo-entry-acts">
                  <IconButton icon={Pencil} label={`Edit ${name}`} onClick={() => { setEditingTx(t); setDialogOpen(true); }} />
                  <IconButton icon={Trash2} tone="danger" label={`Delete ${name}`} onClick={() => setDeletingTx(t)} />
                </div>
              </div>
            );
          })}
        </ReceiptPaper>
      ))}
      </div>

      <TransactionDialog open={dialogOpen} onOpenChange={setDialogOpen} transaction={editingTx} />

      <AlertDialog open={!!deletingTx} onOpenChange={(o) => !o && setDeletingTx(undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this transaction?</AlertDialogTitle>
            <AlertDialogDescription>This will reverse its effect on the account balance. This can't be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
