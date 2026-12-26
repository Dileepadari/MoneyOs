import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Loan, LoanPayment, RecurringRule } from './api';
import { buildUpcomingItems, nextCycle, openCycles } from './upcoming';

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-26T10:00:00')); });
afterEach(() => { vi.useRealTimers(); });

const rule = (over: Partial<RecurringRule> = {}) => ({
  id: 'r', name: 'Rent', type: 'expense', amount: 13_000, frequency: 'monthly', interval_count: 1,
  next_run_date: '2026-10-05', end_date: null, is_active: true, auto_post: false, ...over,
}) as RecurringRule;
const emi = (n: number, due_date: string) => ({
  id: `p${n}`, loan_id: 'l', installment_number: n, principal_component: 3_900, interest_component: 30, due_date,
}) as LoanPayment;
const build = (over: Partial<Parameters<typeof buildUpcomingItems>[0]>) =>
  buildUpcomingItems({ bills: [], loans: [], pendingPayments: [], rules: [], cardStatements: [], ...over });

describe('the next cycle', () => {
  it('never skips a short month', () => {
    expect(nextCycle('2026-01-31', 'monthly', 1)).toBe('2026-02-28');
    expect(nextCycle('2024-02-29', 'yearly', 1)).toBe('2025-02-28');
    expect(nextCycle('2026-12-05', 'monthly', 1)).toBe('2027-01-05');
    expect(nextCycle('2026-12-28', 'weekly', 1)).toBe('2027-01-04');
  });
});

describe('missed payments', () => {
  it('are all found, with the next one kept apart', () => {
    expect(openCycles(rule())).toEqual({ missed: ['2026-10-05', '2026-11-05', '2026-12-05'], next: '2027-01-05' });
  });
  it('do not include one due today', () => {
    expect(openCycles(rule({ next_run_date: '2026-11-26' }))).toEqual({ missed: ['2026-11-26'], next: '2026-12-26' });
  });
  it('stop when the subscription ended', () => {
    expect(openCycles(rule({ end_date: '2026-11-30' }))).toEqual({ missed: ['2026-10-05', '2026-11-05'], next: null });
  });
  it('cannot loop for ever on a broken interval', () => {
    expect(openCycles(rule({ frequency: 'daily', interval_count: 0, next_run_date: '2020-01-01' })).missed).toHaveLength(400);
  });
});

describe('the list of dues', () => {
  it('shows the full rent owed, not just the oldest month', () => {
    const [late, next] = build({ rules: [rule()] });
    expect(late).toMatchObject({ amount: 39_000, missed: 3, overdue: true, dueDate: '2026-10-05', period: 'Oct 2026 to Dec 2026' });
    expect(next).toMatchObject({ amount: 13_000, missed: 0, overdue: false, dueDate: '2027-01-05' });
  });
  it('does the same for an EMI', () => {
    const pendingPayments = [emi(3, '2026-10-25'), emi(4, '2026-11-25'), emi(5, '2026-12-25'), emi(6, '2027-01-25'), emi(7, '2027-02-25')];
    const items = build({ loans: [{ id: 'l', name: 'Phone' } as Loan], pendingPayments });
    expect(items.map((i) => [i.label, i.amount, i.missed])).toEqual([['Phone - EMI 3 to 5', 11_790, 3], ['Phone - EMI 6', 3_930, 0]]);
  });
  it('gives every line its own key, and a new one when another month is missed', () => {
    const before = build({ rules: [rule()] }).map((i) => i.key);
    expect(new Set(before).size).toBe(2);
    vi.setSystemTime(new Date('2027-01-06T10:00:00'));
    expect(before).not.toContain(build({ rules: [rule()] })[0].key);
  });
  it('leaves income out', () => {
    expect(build({ rules: [rule({ type: 'income' })] })).toEqual([]);
  });
});
