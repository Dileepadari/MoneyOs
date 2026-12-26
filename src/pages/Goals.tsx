/**
 * Savings targets, contributions, and the monthly rate needed to hit each date.
 *
 * @module goals
 */
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useGoals, useCreateGoal, useUpdateGoal, useDeleteGoal } from '@/hooks/useMoneyData';
import { useAuth } from '@/contexts/AuthContext';
import { formatMoney, formatDate } from '@/lib/format';
import { Plus, Trash2, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { preventAccidentalDialogClose } from '@/lib/utils';
import { ConfirmDelete } from '@/components/ConfirmDelete';
import { MoneyPot } from '@/components/money/art';
import { Empty, IconButton, PageHead } from '@/components/money/parts';
import { monthlyToReach } from '@/lib/goals';
import { ProgressCardGridSkeleton } from '@/components/skeletons/primitives';
import type { Goal } from '@/lib/api';

export default function Goals() {
  const { user } = useAuth();
  const currency = user?.default_currency || 'INR';
  const { data: goals = [], isLoading } = useGoals();
  const updateGoal = useUpdateGoal();
  const deleteGoal = useDeleteGoal();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | undefined>(undefined);
  const [deleting, setDeleting] = useState<Goal | undefined>(undefined);
  const [contributingTo, setContributingTo] = useState<Goal | undefined>(undefined);
  const [contribution, setContribution] = useState('');

  const addContribution = async () => {
    if (!contributingTo || !contribution) return;
    const newAmount = contributingTo.current_amount + Number(contribution);
    try {
      await updateGoal.mutateAsync({
        id: contributingTo.id,
        payload: { current_amount: newAmount, status: newAmount >= contributingTo.target_amount ? 'completed' : 'active' },
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
      return;
    }
    if (newAmount >= contributingTo.target_amount) toast.success('Goal reached');
    else toast.success('Contribution added');
    setContributingTo(undefined);
    setContribution('');
  };

  return (
    <>
      <PageHead title="Goals" actions={<IconButton icon={Plus} tone="solid" label="New goal" onClick={() => { setEditing(undefined); setOpen(true); }} />}>
        A pot for each thing you are saving for.
      </PageHead>
      <div className="mo-wrap mo-page">
      {isLoading ? <ProgressCardGridSkeleton count={3} className="lg:!grid-cols-3" /> : goals.length === 0 ? (
        <Empty action={<Button onClick={() => { setEditing(undefined); setOpen(true); }}>Start a pot</Button>}>No goals yet. Name something you want and how much it costs.</Empty>
      ) : (
      <div className="mo-grid">
        {goals.map((g) => {
          const perMonth = monthlyToReach(g);
          const done = g.status === 'completed';
          return (
            <article key={g.id} className="mo-tile flex flex-col">
              <div className="mo-tile-head">
                <div className="min-w-0"><h2 className="mo-h3">{g.name}</h2><p>{g.target_date ? `by ${formatDate(g.target_date)}` : 'whenever it gets there'}</p></div>
                <div className="mo-tile-acts">
                  <IconButton icon={Pencil} label={`Edit ${g.name}`} onClick={() => { setEditing(g); setOpen(true); }} />
                  <IconButton icon={Trash2} tone="danger" label={`Delete ${g.name}`} onClick={() => setDeleting(g)} />
                </div>
              </div>
              <div className="mx-auto mb-auto w-full max-w-[230px] pt-4">
                <MoneyPot filled={g.current_amount / g.target_amount}>
                  <text className="mo-pot-sum" x="160" y="182" textAnchor="middle">{Math.min(100, Math.floor((g.current_amount / g.target_amount) * 100))}%</text>
                </MoneyPot>
              </div>
              <p className="mt-3"><b className="mo-entry-sum font-normal">{formatMoney(g.current_amount, currency)}</b> of {formatMoney(g.target_amount, currency)}</p>
              {done ? <p className="mo-good font-bold">You got there.</p> : (
                <>
                  {perMonth > 0 && <p>{formatMoney(perMonth, currency)} a month gets you there in time.</p>}
                  <Button className="mt-3 w-full" onClick={() => setContributingTo(g)}>Put money in</Button>
                </>
              )}
            </article>
          );
        })}
      </div>
      )}
      </div>

      <NewGoalDialog open={open} onOpenChange={setOpen} goal={editing} />

      <Dialog open={!!contributingTo} onOpenChange={(o) => !o && setContributingTo(undefined)}>
        <DialogContent {...preventAccidentalDialogClose}>
          <DialogHeader><DialogTitle>Add to "{contributingTo?.name}"</DialogTitle></DialogHeader>
          <Input type="number" value={contribution} onChange={(e) => setContribution(e.target.value)} placeholder="Amount" autoFocus />
          <DialogFooter>
            <Button variant="outline" onClick={() => setContributingTo(undefined)}>Cancel</Button>
            <Button onClick={addContribution}>Add</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDelete open={!!deleting} onClose={() => setDeleting(undefined)} title={`Delete "${deleting?.name}"?`} onConfirm={() => deleteGoal.mutateAsync(deleting!.id)}>
        The goal and how much you put in it are removed. Your accounts stay as they are.
      </ConfirmDelete>
    </>
  );
}

function NewGoalDialog({ open, onOpenChange, goal }: { open: boolean; onOpenChange: (o: boolean) => void; goal?: Goal }) {
  const createGoal = useCreateGoal();
  const updateGoal = useUpdateGoal();
  const isEdit = !!goal;
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [targetDate, setTargetDate] = useState('');

  useEffect(() => {
    if (!open) return;
    if (goal) {
      setName(goal.name);
      setTargetAmount(String(goal.target_amount));
      setTargetDate(goal.target_date || '');
    } else {
      setName(''); setTargetAmount(''); setTargetDate('');
    }
  }, [open, goal]);

  const save = async () => {
    if (!name || !targetAmount) { toast.error('Name and target amount are required'); return; }
    try {
      if (isEdit) {
        await updateGoal.mutateAsync({ id: goal!.id, payload: { name, target_amount: Number(targetAmount), target_date: targetDate || null } });
        toast.success('Goal updated');
      } else {
        await createGoal.mutateAsync({ name, target_amount: Number(targetAmount), target_date: targetDate || undefined });
        toast.success('Goal created');
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent {...preventAccidentalDialogClose}>
        <DialogHeader><DialogTitle>{isEdit ? 'Edit goal' : 'New goal'}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Emergency fund" />
          </div>
          <div>
            <Label>Target amount</Label>
            <Input type="number" value={targetAmount} onChange={(e) => setTargetAmount(e.target.value)} placeholder="100000" />
          </div>
          <div>
            <Label>Target date (optional)</Label>
            <Input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={createGoal.isPending || updateGoal.isPending}>{isEdit ? 'Save changes' : 'Create'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
