/**
 * Records the payments of one loan or subscription, after saying exactly what
 * that does to the account.
 *
 * @module dues
 */
import { useState } from 'react';
import { toast } from 'sonner';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { useCatchUp } from '@/hooks/useMoneyData';
import type { DuePayment } from '@/lib/upcoming';
import { formatMoney } from '@/lib/format';

interface Props {
  name: string;
  payments: DuePayment[];
  /** What they cover, "Oct 2026 to Dec 2026". */
  span?: string;
  total: number;
  currency: string;
  /** The account the money comes out of. */
  account?: string;
  /** Missed payments go on the day each was due. One paid as it falls due goes on today. */
  onDueDate?: boolean;
}

export function CatchUpButton({ name, payments, span, total, currency, account, onDueDate = true }: Props) {
  const [open, setOpen] = useState(false);
  const catchUp = useCatchUp();
  const count = payments.length;
  const many = count > 1;

  const record = async () => {
    try {
      await catchUp.mutateAsync({ payments, onDueDate });
      toast.success(many ? `Recorded ${count} payments for ${name}` : `${name} is marked paid`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={catchUp.isPending}>
        {catchUp.isPending ? 'Recording...' : many ? `Mark all ${count} paid` : 'Mark paid'}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{many ? `Mark ${count} payments as paid?` : `Mark ${name} as paid?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {many ? `${name}${span ? `, ${span}` : ''}. ` : span ? `For ${span}. ` : ''}
              This records {many ? `${count} payments, ${formatMoney(total, currency)} in all` : `a payment of ${formatMoney(total, currency)}`},{' '}
              {onDueDate ? (many ? 'each on the day it was due' : 'on the day it was due') : 'dated today'},
              and takes that amount off {account ? `the balance of ${account}` : 'the account'} in MoneyOS. No real money moves.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={record}>{many ? 'Mark all paid' : 'Mark paid'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
