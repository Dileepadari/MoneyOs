import type { DuePayment } from '@/lib/upcoming';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  accounts, categories, paymentMethods, transactions, loans, budgets, goals, bills, recurringRules, reports, processDue, creditCards, captured,
  type CreateTransactionInput, type CreateLoanInput, type Account, type Category, type PaymentMethod, type Budget, type Goal, type Bill, type RecurringRule, type CapturedPayment, type CaptureSource,
} from '@/lib/api';

/**
 * React Query bindings for every MoneyOS resource.
 *
 * Queries are keyed by resource name so a mutation can invalidate a whole area
 * without each call site knowing what else depends on it.
 *
 * @module data
 */

/**
 * Invalidates everything a money movement can change: balances, the ledger,
 * reports, loans and card statements. Coarser than per-call invalidation, and
 * the reason no screen shows a stale balance after a write.
 */
function useMoneyMutationInvalidation() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['accounts'] });
    qc.invalidateQueries({ queryKey: ['transactions'] });
    qc.invalidateQueries({ queryKey: ['reports'] });
    qc.invalidateQueries({ queryKey: ['loans'] });
    qc.invalidateQueries({ queryKey: ['credit-card-statements'] });
  };
}

export function useAccounts() {
  return useQuery({ queryKey: ['accounts'], queryFn: accounts.list });
}

/**
 * Per-card statement cycle: what is billed, what is not yet billed, when it is
 * due. Computed server-side so the dashboard, bell and accounts page cannot
 * disagree about the same card.
 *
 * @module credit-cards
 * @public
 */
export function useCreditCardStatements() {
  return useQuery({ queryKey: ['credit-card-statements'], queryFn: creditCards.statements });
}

export function useCategories(kind?: 'expense' | 'income') {
  return useQuery({ queryKey: ['categories', kind], queryFn: () => categories.list(kind) });
}

export function usePaymentMethods() {
  return useQuery({ queryKey: ['payment_methods'], queryFn: paymentMethods.list });
}

export function useCreatePaymentMethod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Partial<PaymentMethod>) => paymentMethods.create(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['payment_methods'] }),
  });
}

export function useUpdatePaymentMethod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<PaymentMethod> }) => paymentMethods.update(id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['payment_methods'] }),
  });
}

export function useDeletePaymentMethod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => paymentMethods.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['payment_methods'] }),
  });
}

export function useTransactions(params: Parameters<typeof transactions.list>[0] = {}) {
  return useQuery({ queryKey: ['transactions', params], queryFn: () => transactions.list(params) });
}

export function useCreateTransaction() {
  const invalidate = useMoneyMutationInvalidation();
  return useMutation({
    mutationFn: (input: CreateTransactionInput) => transactions.create(input),
    onSuccess: invalidate,
  });
}

export function useUpdateTransaction() {
  const invalidate = useMoneyMutationInvalidation();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<CreateTransactionInput> }) => transactions.update(id, payload),
    onSuccess: invalidate,
  });
}

export function useDeleteTransaction() {
  const invalidate = useMoneyMutationInvalidation();
  return useMutation({
    mutationFn: (id: string) => transactions.remove(id),
    onSuccess: invalidate,
  });
}

export function useCreateAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Partial<Account>) => accounts.create(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['accounts'] }),
  });
}

export function useUpdateAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<Account> }) => accounts.update(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['accounts'] });
      qc.invalidateQueries({ queryKey: ['credit-card-statements'] });
    },
  });
}

export function useTransferFunds() {
  const invalidate = useMoneyMutationInvalidation();
  return useMutation({
    mutationFn: ({ from, to, amount, description }: { from: string; to: string; amount: number; description?: string }) =>
      accounts.transfer(from, to, amount, description),
    onSuccess: invalidate,
  });
}

export function useCreateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Partial<Category>) => categories.create(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['categories'] }),
  });
}

export function useUpdateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<Category> }) => categories.update(id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['categories'] }),
  });
}

export function useDeleteCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => categories.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['categories'] }),
  });
}

export function useLoans() {
  return useQuery({ queryKey: ['loans'], queryFn: loans.list });
}

export function useLoanSchedule(loanId: string | undefined) {
  return useQuery({ queryKey: ['loan-schedule', loanId], queryFn: () => loans.schedule(loanId!), enabled: !!loanId });
}

export function usePendingLoanPayments() {
  return useQuery({ queryKey: ['loan-payments-pending'], queryFn: loans.pendingPayments });
}

export function useCreateLoan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateLoanInput) => loans.create(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['loans'] }),
  });
}

export function useUpdateLoan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<CreateLoanInput> }) => loans.update(id, payload),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['loans'] });
      qc.invalidateQueries({ queryKey: ['loan-schedule', vars.id] });
      qc.invalidateQueries({ queryKey: ['loan-payments-pending'] });
    },
  });
}

export function useDeleteLoan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => loans.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['loans'] });
      qc.invalidateQueries({ queryKey: ['loan-payments-pending'] });
    },
  });
}

export function usePayLoanInstallment() {
  const invalidate = useMoneyMutationInvalidation();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ loanId, paymentId }: { loanId: string; paymentId: string }) => loans.payInstallment(loanId, paymentId),
    onSuccess: (_data, vars) => {
      invalidate();
      qc.invalidateQueries({ queryKey: ['loan-schedule', vars.loanId] });
      qc.invalidateQueries({ queryKey: ['loan-payments-pending'] });
    },
  });
}

/**
 * Records payments one after another, oldest first. Missed ones go on the day they
 * were due; one paid as it falls due is recorded today.
 *
 * In order because a subscription only accepts its current cycle. Every payment is
 * guarded on the server, so if one fails the rest are left alone and trying again
 * picks up where it stopped.
 */
export function useCatchUp() {
  const invalidate = useMoneyMutationInvalidation();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ payments, onDueDate = true }: { payments: DuePayment[]; onDueDate?: boolean }) => {
      let done = 0;
      try {
        for (const p of payments) {
          if ('ruleId' in p) await recurringRules.post(p.ruleId, p.period, onDueDate);
          else await loans.payInstallment(p.loanId, p.paymentId, onDueDate);
          done++;
        }
      } catch (err) {
        const why = err instanceof Error ? err.message : 'Something went wrong';
        throw new Error(done ? `Recorded ${done} of ${payments.length}, then stopped: ${why}` : why);
      }
      return done;
    },
    onSettled: () => {
      invalidate();
      for (const key of ['recurring_rules', 'loan-schedule', 'loan-payments-pending', 'loans']) qc.invalidateQueries({ queryKey: [key] });
    },
  });
}

export function useBudgets() {
  return useQuery({ queryKey: ['budgets'], queryFn: budgets.list });
}

export function useCreateBudget() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Partial<Budget>) => budgets.create(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['budgets'] }),
  });
}

export function useUpdateBudget() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<Budget> }) => budgets.update(id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['budgets'] }),
  });
}

export function useDeleteBudget() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => budgets.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['budgets'] }),
  });
}

export function useGoals() {
  return useQuery({ queryKey: ['goals'], queryFn: goals.list });
}

export function useCreateGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Partial<Goal>) => goals.create(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['goals'] }),
  });
}

export function useUpdateGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<Goal> }) => goals.update(id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['goals'] }),
  });
}

export function useDeleteGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => goals.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['goals'] }),
  });
}

export function useBills() {
  return useQuery({ queryKey: ['bills'], queryFn: bills.list });
}

export function useCreateBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Partial<Bill>) => bills.create(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bills'] }),
  });
}

export function useUpdateBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<Bill> }) => bills.update(id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bills'] }),
  });
}

export function useDeleteBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => bills.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bills'] }),
  });
}

export function useRecurringRules() {
  return useQuery({ queryKey: ['recurring_rules'], queryFn: recurringRules.list });
}

export function useCreateRecurringRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Partial<RecurringRule>) => recurringRules.create(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['recurring_rules'] }),
  });
}

export function useUpdateRecurringRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<RecurringRule> }) => recurringRules.update(id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['recurring_rules'] }),
  });
}

export function useDeleteRecurringRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => recurringRules.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['recurring_rules'] }),
  });
}

export function usePostRecurringRule() {
  const invalidate = useMoneyMutationInvalidation();
  const qc = useQueryClient();
  return useMutation({
    // `period` is the cycle the UI was showing. The server rejects a stale one,
    // which is what stops a double click posting next month's payment too.
    mutationFn: ({ id, period }: { id: string; period?: string }) => recurringRules.post(id, period),
    onSuccess: () => {
      invalidate();
      qc.invalidateQueries({ queryKey: ['recurring_rules'] });
    },
    onError: () => qc.invalidateQueries({ queryKey: ['recurring_rules'] }),
  });
}

/**
 * Catch-up pass for auto-posting subscriptions and credit-card autopay.
 *
 * There is no scheduler on the host, so the app runs this once per load in
 * place of a cron job. See DEVDOC "Catch-up processing".
 *
 * @module recurring
 * @public
 */
export function useProcessDue() {
  const invalidate = useMoneyMutationInvalidation();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => processDue.run(),
    onSuccess: (data) => {
      if (data.posted_recurring.length > 0 || data.autopay_settled.length > 0) {
        invalidate();
        qc.invalidateQueries({ queryKey: ['recurring_rules'] });
      }
    },
  });
}

export function useReportsSummary(range: 'day' | 'week' | 'month' | 'year' | 'custom', start?: string, end?: string) {
  return useQuery({ queryKey: ['reports', range, start, end], queryFn: () => reports.summary(range, start, end) });
}

/** Payments read from messages. Looked at when the app is opened or come back to, never on a timer. */
export function useCaptured() {
  return useQuery({ queryKey: ['captured'], queryFn: captured.list });
}

/** Everything that can be done with one of them. */
export function useCapturedActions() {
  const qc = useQueryClient();
  const invalidate = useMoneyMutationInvalidation();
  const again = () => qc.invalidateQueries({ queryKey: ['captured'] });
  const add = useMutation({
    mutationFn: ({ payment, entry }: { payment: CapturedPayment; entry: CreateTransactionInput }) => captured.add(payment, entry),
    onSettled: () => { invalidate(); return again(); },
  });
  const sameAs = useMutation({ mutationFn: ({ id, entry }: { id: string; entry: string }) => captured.sameAs(id, entry), onSettled: again });
  const ignore = useMutation({ mutationFn: captured.ignore, onSettled: again });
  const split = useMutation({ mutationFn: captured.split, onSettled: again });
  return { add, sameAs, ignore, split };
}

export function useCaptureSources() {
  return useQuery({ queryKey: ['capture-sources'], queryFn: captured.sources, select: (d) => d.sources });
}

/** Accounts whose messages are thrown away. */
export function useIgnoredAccounts() {
  return useQuery({ queryKey: ['capture-sources'], queryFn: captured.sources, select: (d) => d.ignored ?? [] });
}

export function useIgnoredAccountActions() {
  const qc = useQueryClient();
  const again = () => Promise.all([qc.invalidateQueries({ queryKey: ['capture-sources'] }), qc.invalidateQueries({ queryKey: ['captured'] })]);
  return {
    add: useMutation({ mutationFn: ({ number, name }: { number: string; name: string }) => captured.ignoreAccount(number, name), onSuccess: again }),
    remove: useMutation({ mutationFn: captured.hearAccount, onSuccess: again }),
  };
}

export function useAddCaptureSource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ name, kind }: { name: string; kind: CaptureSource['kind'] }) => captured.addSource(name, kind),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['capture-sources'] }),
  });
}

export function useRemoveCaptureSource() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: captured.removeSource, onSuccess: () => qc.invalidateQueries({ queryKey: ['capture-sources'] }) });
}
