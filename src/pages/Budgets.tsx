/**
 * Per-category monthly spending limits and progress against them.
 *
 * @module budgets
 */
import { useEffect, useState, type CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useBudgets, useCategories, useCreateBudget, useUpdateBudget, useDeleteBudget, useReportsSummary } from '@/hooks/useMoneyData';
import { useAuth } from '@/contexts/AuthContext';
import { formatMoney } from '@/lib/format';
import { Plus, Trash2, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { preventAccidentalDialogClose } from '@/lib/utils';
import { ConfirmDelete } from '@/components/ConfirmDelete';
import { CoinStack } from '@/components/money/art';
import { Empty, IconButton, PageHead } from '@/components/money/parts';
import { coinsLeft } from '@/lib/story';
import { ProgressCardGridSkeleton } from '@/components/skeletons/primitives';
import type { Budget, BudgetPeriod } from '@/lib/api';

export default function Budgets() {
  const { user } = useAuth();
  const currency = user?.default_currency || 'INR';
  const { data: budgets = [], isLoading } = useBudgets();
  const { data: categories = [] } = useCategories('expense');
  const { data: summary } = useReportsSummary('month');
  const deleteBudget = useDeleteBudget();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Budget | undefined>(undefined);
  const [deleting, setDeleting] = useState<Budget | undefined>(undefined);
  const active = budgets.filter((b) => b.is_active);

  const categoryName = Object.fromEntries(categories.map((c) => [c.id, c.name]));
  const spentByCategory = summary?.by_category ?? {};
  const overallSpent = summary?.totals.expense ?? 0;

  return (
    <>
      <PageHead title="Budgets" actions={<IconButton icon={Plus} tone="solid" label="New budget" onClick={() => { setEditing(undefined); setOpen(true); }} />}>
        Each coin is a tenth of a limit. The empty rings are what you have spent.
      </PageHead>
      <div className="mo-wrap mo-page">
      {isLoading ? <ProgressCardGridSkeleton count={4} /> : active.length === 0 ? (
        <Empty action={<Button onClick={() => { setEditing(undefined); setOpen(true); }}>Set a budget</Button>}>No budgets yet. Set a limit and see what is left of it as you spend.</Empty>
      ) : (
      <div className="mo-grid" style={{ '--min': '330px', '--coin-gone': 'var(--mo-line)' } as CSSProperties}>
        {active.map((b) => {
          const spent = b.category_id ? (spentByCategory[b.category_id] || 0) : overallSpent;
          const left = b.amount_limit - spent;
          const name = b.category_id ? categoryName[b.category_id] || 'Category' : 'All spending';
          return (
            <article key={b.id} className="mo-tile grid grid-cols-[clamp(60px,22vw,92px)_minmax(0,1fr)] items-end gap-x-4 sm:grid-cols-[108px_minmax(0,1fr)]">
              <CoinStack left={coinsLeft(spent, b.amount_limit)} />
              <div className="flex h-full min-w-0 flex-col">
                <div className="mo-tile-head">
                  <div className="min-w-0"><h2 className="mo-h3">{name}</h2><p className="capitalize">{b.period}</p></div>
                  <div className="mo-tile-acts">
                    <IconButton icon={Pencil} label={`Edit the ${name} budget`} onClick={() => { setEditing(b); setOpen(true); }} />
                    <IconButton icon={Trash2} tone="danger" label={`Delete the ${name} budget`} onClick={() => setDeleting(b)} />
                  </div>
                </div>
                <p className={`mo-entry-sum mt-auto ${left < 0 ? 'mo-late' : ''}`}>{left < 0 ? `${formatMoney(-left, currency)} over` : `${formatMoney(left, currency)} left`}</p>
                <p>{formatMoney(spent, currency)} spent of {formatMoney(b.amount_limit, currency)}</p>
              </div>
            </article>
          );
        })}
      </div>
      )}
      </div>

      <NewBudgetDialog open={open} onOpenChange={setOpen} budget={editing} />
      <ConfirmDelete open={!!deleting} onClose={() => setDeleting(undefined)} title="Delete this budget?" onConfirm={() => deleteBudget.mutateAsync(deleting!.id)}>
        The limit goes away. Your entries stay as they are.
      </ConfirmDelete>
    </>
  );
}

function NewBudgetDialog({ open, onOpenChange, budget }: { open: boolean; onOpenChange: (o: boolean) => void; budget?: Budget }) {
  const { data: categories = [] } = useCategories('expense');
  const createBudget = useCreateBudget();
  const updateBudget = useUpdateBudget();
  const isEdit = !!budget;
  const [categoryId, setCategoryId] = useState('overall');
  const [period, setPeriod] = useState<BudgetPeriod>('monthly');
  const [amount, setAmount] = useState('');

  useEffect(() => {
    if (!open) return;
    if (budget) {
      setCategoryId(budget.category_id || 'overall');
      setPeriod(budget.period);
      setAmount(String(budget.amount_limit));
    } else {
      setCategoryId('overall');
      setPeriod('monthly');
      setAmount('');
    }
  }, [open, budget]);

  const save = async () => {
    if (!amount) { toast.error('Enter an amount'); return; }
    try {
      if (isEdit) {
        await updateBudget.mutateAsync({
          id: budget!.id,
          payload: { category_id: categoryId === 'overall' ? null : categoryId, period, amount_limit: Number(amount) },
        });
        toast.success('Budget updated');
      } else {
        await createBudget.mutateAsync({
          category_id: categoryId === 'overall' ? undefined : categoryId,
          period,
          amount_limit: Number(amount),
          start_date: new Date().toISOString().slice(0, 10),
        });
        toast.success('Budget created');
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent {...preventAccidentalDialogClose}>
        <DialogHeader><DialogTitle>{isEdit ? 'Edit budget' : 'New budget'}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Category</Label>
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="overall">Overall spending</SelectItem>
                {categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Period</Label>
            <Select value={period} onValueChange={(v) => setPeriod(v as BudgetPeriod)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="weekly">Weekly</SelectItem>
                <SelectItem value="monthly">Monthly</SelectItem>
                <SelectItem value="yearly">Yearly</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Limit amount</Label>
            <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="10000" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={createBudget.isPending || updateBudget.isPending}>{isEdit ? 'Save changes' : 'Create'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
