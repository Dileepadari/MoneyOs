/**
 * One thing that has to be paid, written out as a cheque.
 *
 * @module dues
 */
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { CatchUpButton } from '@/components/CatchUpButton';
import { useUpdateBill } from '@/hooks/useMoneyData';
import { formatMoney, formatRelativeDay } from '@/lib/format';
import { amountInWords } from '@/lib/story';
import { daysUntil, type UpcomingItem } from '@/lib/upcoming';
import { PaperLines } from './art';

function lateness(due: UpcomingItem): string {
  if (due.missed > 1) return `${due.missed} missed`;
  const days = -daysUntil(due.dueDate);
  if (days > 0) return days === 1 ? '1 day late' : `${days} days late`;
  return formatRelativeDay(due.dueDate);
}

function Act({ due, currency, account }: { due: UpcomingItem; currency: string; account?: string }) {
  const updateBill = useUpdateBill();
  const tick = async () => {
    try {
      await updateBill.mutateAsync({ id: due.billId!, payload: { is_paid: true } });
      toast.success(`${due.label} is ticked off`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  };
  if (due.payments.length) {
    return <CatchUpButton name={due.label} payments={due.payments} span={due.period} total={due.amount} currency={currency} account={account} onDueDate={due.overdue} />;
  }
  if (due.billId) return <Button onClick={tick} disabled={updateBill.isPending} title="Ticks the reminder off. Your balance does not change.">Tick off</Button>;
  if (due.auto) return <b>Pays itself</b>;
  if (due.waits) return <b>After the late ones</b>;
  return <Button asChild variant="outline"><Link to={due.href}>See the card</Link></Button>;
}

export function Cheque({ due, currency, account, wide }: { due: UpcomingItem; currency: string; account?: string; wide?: boolean }) {
  const words = amountInWords(due.amount, currency);
  return (
    <article className={`mo-cheque ${due.overdue ? 'mo-cheque-late' : ''} ${wide ? 'mo-cheque-wide' : ''}`}>
      <PaperLines />
      <div className="mo-cheque-body">
        <div className="min-w-0">
          <p className="mo-cheque-top"><span>Pay</span><b className={due.overdue ? 'mo-late' : 'mo-good'}>{lateness(due)}</b></p>
          <h3 className="mo-cheque-to">{due.label}</h3>
          <p className="mo-cheque-words">{[words, due.period && `for ${due.period}`].filter(Boolean).join(', ') || ' '}</p>
        </div>
        <div className="mo-cheque-pay">
          <span className="mo-cheque-sum">{formatMoney(due.amount, currency)}</span>
          <Act due={due} currency={currency} account={account} />
        </div>
      </div>
      <p className="mo-cheque-from">{[account, due.dueDate.split('-').reverse().join('-')].filter(Boolean).join('   ')}</p>
    </article>
  );
}
