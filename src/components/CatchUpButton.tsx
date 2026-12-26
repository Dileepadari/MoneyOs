/**
 * Records every missed payment of one loan or subscription, after saying exactly
 * what that does to the account.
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
import { useCatchUp, type MissedPayment } from '@/hooks/useMoneyData';
import { formatMoney } from '@/lib/format';

interface Props {
  name: string;
  payments: MissedPayment[];
  /** What they cover, "Oct 2026 to Dec 2026". */
  span: string;
  total: number;
  currency: string;
  /** The account the money comes out of. */
  account?: string;
}

export function CatchUpButton({ name, payments, span, total, currency, account }: Props) {
  const [open, setOpen] = useState(false);
  const catchUp = useCatchUp();
  const count = payments.length;

  const record = async () => {
    try {
      await catchUp.mutateAsync(payments);
      toast.success(`Recorded ${count} payments for ${name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)} disabled={catchUp.isPending}>
        {catchUp.isPending ? 'Recording...' : `Mark all ${count} paid`}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mark {count} payments as paid?</AlertDialogTitle>
            <AlertDialogDescription>
              {name}, {span}. This records {count} payments, {formatMoney(total, currency)} in all, each on the day it was due,
              and takes that amount off {account ? `${account}'s` : 'the account'} balance in MoneyOS. No real money moves.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={record}>Mark all paid</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
