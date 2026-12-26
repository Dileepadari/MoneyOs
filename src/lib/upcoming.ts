/**
 * The single source of "what money is about to move".
 *
 * The dashboard's upcoming-dues card and the notifications bell both read from
 * here, so an EMI, subscription, bill or card statement has one place deciding
 * its due date, amount and overdue state rather than two copies that drift.
 *
 * @module dues
 */
import type { Bill, CreditCardStatement, Loan, LoanPayment, RecurringRule } from './api';
import { formatCyclePeriod } from './format';

export type UpcomingKind = 'loan' | 'bill' | 'recurring' | 'credit_card';

export interface UpcomingItem {
  key: string;
  kind: UpcomingKind;
  label: string;
  /** Which cycle/month this covers, when that isn't obvious from the label. */
  period?: string;
  /** Everything owed on this line. For missed payments that is all of them. */
  amount: number;
  /** The oldest date on the line, YYYY-MM-DD. */
  dueDate: string;
  overdue: boolean;
  /** How many payments have gone by unpaid. 0 when it is not late. */
  missed: number;
  href: string;
  /** The payments to record when it is settled, oldest first. Empty when it cannot be from here. */
  payments: DuePayment[];
  billId?: string;
  accountId?: string;
  /** Pays itself on the day, so there is nothing to do. */
  auto?: boolean;
  /** An earlier payment of the same thing is still open and has to go first. */
  waits?: boolean;
}

/** One payment: an instalment of a loan, or a cycle of a subscription. */
export type DuePayment = { loanId: string; paymentId: string } | { ruleId: string; period: string };

/** Whole days from today to a `YYYY-MM-DD` date; negative once overdue. @public */
export function daysUntil(dateStr: string): number {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  const target = new Date(y, m - 1, d);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

const pad = (n: number) => String(n).padStart(2, '0');
const toStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** The cycle after this one. Must agree with advanceDate in the MoneyOS function. @public */
export function nextCycle(date: string, frequency: string, interval: number): string {
  const [y, m, d] = date.split('-').map(Number);
  if (frequency === 'daily') return toStr(new Date(y, m - 1, d + interval));
  if (frequency === 'weekly') return toStr(new Date(y, m - 1, d + 7 * interval));
  const months = (frequency === 'yearly' ? 12 : 1) * interval;
  // Clamped, so a payment due on the 31st lands on the last day of a short month.
  const lastDay = new Date(y, m + months, 0).getDate();
  return toStr(new Date(y, m - 1 + months, Math.min(d, lastDay)));
}

/** A daily rule nobody has opened for a year is enough; past that, stop counting. */
const MAX_MISSED = 400;

/** The cycles of a rule that have gone by unpaid, and the next one still to come. @public */
export function openCycles(
  rule: Pick<RecurringRule, 'frequency' | 'interval_count' | 'next_run_date' | 'end_date'>,
): { missed: string[]; next: string | null } {
  const missed: string[] = [];
  const ended = (date: string) => Boolean(rule.end_date && date > rule.end_date);
  let date = rule.next_run_date;
  while (daysUntil(date) < 0 && !ended(date) && missed.length < MAX_MISSED) {
    missed.push(date);
    date = nextCycle(date, rule.frequency, Math.max(1, rule.interval_count));
  }
  return { missed, next: daysUntil(date) >= 0 && !ended(date) ? date : null };
}

/** "Oct 2026", or "Oct 2026 to Dec 2026" when several were missed. @public */
export function periodSpan(frequency: string, dates: string[]): string {
  const first = formatCyclePeriod(frequency, dates[0]);
  const last = formatCyclePeriod(frequency, dates[dates.length - 1]);
  return first === last ? first : `${first} to ${last}`;
}

const emiAmount = (p: LoanPayment) => p.principal_component + p.interest_component;

/**
 * Merges every obligation into one list, soonest first.
 *
 * Missed payments of one loan or subscription share a line with the full amount
 * owed, because showing only the oldest makes three months of rent look like one.
 * The next payment to come has a line of its own.
 *
 * @param params Each source in its own list; callers pass whatever they have
 *   loaded, and an empty list simply contributes nothing.
 * @public
 */
export function buildUpcomingItems(params: {
  bills: Bill[];
  loans: Loan[];
  pendingPayments: LoanPayment[];
  rules: RecurringRule[];
  cardStatements: CreditCardStatement[];
}): UpcomingItem[] {
  const { bills, loans, pendingPayments, rules, cardStatements } = params;
  const out: UpcomingItem[] = [];

  for (const b of bills) {
    if (b.is_paid) continue;
    out.push({ key: `bill-${b.id}`, kind: 'bill', label: b.name, amount: b.amount, dueDate: b.due_date, overdue: daysUntil(b.due_date) < 0, missed: daysUntil(b.due_date) < 0 ? 1 : 0, href: '/loans', billId: b.id, payments: [] });
  }

  const loanName = Object.fromEntries(loans.map((l) => [l.id, l.name]));
  const byLoan = new Map<string, LoanPayment[]>();
  for (const p of pendingPayments) byLoan.set(p.loan_id, [...(byLoan.get(p.loan_id) ?? []), p]);
  for (const [loanId, payments] of byLoan) {
    const late = payments.filter((p) => daysUntil(p.due_date) < 0);
    const next = payments.find((p) => daysUntil(p.due_date) >= 0);
    for (const group of [late, next ? [next] : []]) {
      if (!group.length) continue;
      const [first] = group;
      const last = group[group.length - 1];
      out.push({
        key: `loan-${first.id}`, kind: 'loan',
        label: `${loanName[loanId] ?? 'Loan'} - EMI ${first.installment_number}${group.length > 1 ? ` to ${last.installment_number}` : ''}`,
        amount: group.reduce((sum, p) => sum + emiAmount(p), 0),
        dueDate: first.due_date, overdue: group === late, missed: group === late ? late.length : 0, href: '/loans',
        accountId: loans.find((l) => l.id === loanId)?.account_id,
        payments: group.map((p) => ({ loanId, paymentId: p.id })),
      });
    }
  }

  for (const r of rules) {
    if (!r.is_active || r.type === 'income') continue;
    const { missed, next } = openCycles(r);
    const line = { key: `rule-${r.id}`, kind: 'recurring' as const, label: r.name, href: '/loans', accountId: r.account_id, auto: r.auto_post };
    const pay = (periods: string[]) => (r.auto_post ? [] : periods.map((period) => ({ ruleId: r.id, period })));
    if (missed.length) {
      out.push({ ...line, period: periodSpan(r.frequency, missed), amount: r.amount * missed.length, dueDate: missed[0], overdue: true, missed: missed.length, payments: pay(missed) });
    }
    if (next) out.push({ ...line, period: formatCyclePeriod(r.frequency, next), amount: r.amount, dueDate: next, overdue: false, missed: 0, payments: missed.length ? [] : pay([next]), waits: missed.length > 0 && !r.auto_post });
  }

  // Only the closed statement is a due. Spend after the statement date sits in
  // unbilled_spend and is not owed until the next cycle.
  for (const s of cardStatements) {
    if (s.amount_due <= 0 || !s.due_date) continue;
    out.push({
      key: `card-${s.account_id}`, kind: 'credit_card', label: `${s.name} bill`,
      period: s.statement_date ? `${formatCyclePeriod('monthly', s.statement_date)} statement` : undefined,
      amount: s.amount_due, dueDate: s.due_date, overdue: daysUntil(s.due_date) < 0, missed: daysUntil(s.due_date) < 0 ? 1 : 0, href: '/accounts', accountId: s.account_id, auto: s.autopay_enabled, payments: [],
    });
  }

  // A subscription's late line and its next one share a rule, so the date is part
  // of the key. It also means a dismissed reminder comes back for the next month.
  return out
    .map((i) => ({ ...i, key: `${i.key}@${i.dueDate}${i.missed > 1 ? `x${i.missed}` : ''}` }))
    .sort((x, y) => x.dueDate.localeCompare(y.dueDate));
}
