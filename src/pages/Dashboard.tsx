/**
 * Home: what you have, what has to be paid, what you spent lately, and what is
 * left of each budget.
 *
 * @module dashboard
 */
import { useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import {
  useAccounts, useBills, useBudgets, useCaptured, useCategories, useCreditCardStatements, useGoals, useLoans, usePendingLoanPayments,
  useRecurringRules, useReportsSummary, useTransactions,
} from '@/hooks/useMoneyData';
import { useAuth } from '@/contexts/AuthContext';
import { formatDayMonth, formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { TransactionDialog } from '@/components/transactions/TransactionDialog';
import { DashboardSkeleton } from '@/components/skeletons/pages';
import { Button } from '@/components/ui/button';
import { Cheque } from '@/components/money/Cheque';
import { CoinStack, CoverLines, MoneyPot, Wallet } from '@/components/money/art';
import { Empty, ReceiptPaper } from '@/components/money/parts';
import type { Transaction } from '@/lib/api';
import { balanceLine, byDay, coinsLeft, type Receipt } from '@/lib/story';
import { buildUpcomingItems, daysUntil } from '@/lib/upcoming';
import { monthlyToReach } from '@/lib/goals';

const UPCOMING_WINDOW_DAYS = 15;
const RECEIPT_DAYS = 5;
const RECEIPT_LINES = 4;

export default function Dashboard() {
  const { user } = useAuth();
  const currency = user?.default_currency || 'INR';
  const { data: accounts = [], isLoading: accountsLoading } = useAccounts();
  const { data: recent = [] } = useTransactions({ limit: 60 });
  const { data: summary, isLoading: summaryLoading } = useReportsSummary('month');
  const { data: loans = [] } = useLoans();
  const { data: pendingPayments = [] } = usePendingLoanPayments();
  const { data: bills = [] } = useBills();
  const { data: rules = [] } = useRecurringRules();
  const { data: cardStatements = [] } = useCreditCardStatements();
  const slips = useCaptured().data?.waiting.length ?? 0;
  const [editing, setEditing] = useState<Transaction | undefined>(undefined);

  // Cards are left out: their balance is negative when owed, so counting them
  // would take card spending off the cash you have the moment it is swiped.
  // Card debt still counts in net worth and has its own cheque below.
  const purses = accounts.filter((a) => a.type !== 'credit' && !a.is_archived);
  const balance = purses.reduce((s, a) => s + a.current_balance, 0);
  const accountName = Object.fromEntries(accounts.map((a) => [a.id, a.name]));

  const dues = useMemo(
    () => buildUpcomingItems({ bills, loans, pendingPayments, rules, cardStatements }).filter((i) => daysUntil(i.dueDate) <= UPCOMING_WINDOW_DAYS),
    [bills, loans, pendingPayments, rules, cardStatements],
  );
  const days = useMemo(() => byDay(recent).slice(0, RECEIPT_DAYS), [recent]);

  if (accountsLoading || summaryLoading) return <DashboardSkeleton />;
  const month = [summary?.totals.income, summary?.totals.expense, summary?.net_worth].map((n) => formatMoney(n ?? 0, currency));
  // Three long sums do not fit side by side on a phone, so they go one under the other.
  const monthLong = month.some((m) => m.length > 9);
  const total = formatMoney(balance, currency);
  const notes = [...purses].sort((a, b) => b.current_balance - a.current_balance)
    .map((a) => ({ id: a.id, name: a.name, amount: formatMoney(a.current_balance, a.currency) }));
  // Rozha One is about 0.56 of its size wide, so a long sum gets smaller type instead of a second line.
  const sumStyle = { '--sum': `${Math.min(17, 150 / total.length)}vw`, '--sum-max': `${Math.min(8.6, 58 / total.length)}rem` } as CSSProperties;

  return (
    <>
      <section className="mo-cover">
        <CoverLines />
        <div className="mo-wrap mo-cover-body">
          <div className="mo-have">
            <p>You have</p>
            <h1 style={sumStyle}>{total}</h1>
            <p className="mo-have-line">
              {purses.length ? balanceLine(balance, dues, currency, UPCOMING_WINDOW_DAYS) : 'Add your first account to start.'}
            </p>
            <div className="mo-have-acts">
              {dues.length > 0 && <Button asChild><a href="#dues">See what is due</a></Button>}
              <Button asChild variant="outline"><Link to="/accounts">{purses.length ? 'Correct a balance' : 'Add an account'}</Link></Button>
            </div>
          </div>
          <Wallet notes={notes} more={Math.max(0, notes.length - 3)} />
        </div>
      </section>

      <div className="mo-wrap"><dl className={cn('mo-month', monthLong && 'is-long')}>
        <div><dt>In this month</dt><dd className="mo-good">{month[0]}</dd></div>
        <div><dt>Out this month</dt><dd className="mo-late">{month[1]}</dd></div>
        <div><dt>Net worth</dt><dd>{month[2]}</dd></div>
      </dl></div>

      {slips > 0 && (
        <div className="mo-wrap mo-waiting">
          <p>{slips} {slips === 1 ? 'payment' : 'payments'} read from your messages.</p>
          <Button asChild><Link to="/slips">Check {slips === 1 ? 'it' : 'them'}</Link></Button>
        </div>
      )}

      {dues.length > 0 && (
        <section id="dues" className="mo-section mo-dues scroll-mt-16" aria-labelledby="dues-title">
          <div className="mo-wrap">
            <div className="mo-section-head">
              <h2 id="dues-title" className="mo-h2">Cheques to sign</h2>
              <p>{dues.length} to pay by {formatDayMonth(new Date(Date.now() + UPCOMING_WINDOW_DAYS * 864e5))}.</p>
              <Link to="/loans" className="mo-link">All dues</Link>
            </div>
            <div className="mo-cheques">
              {dues.map((d, i) => (
                <Cheque key={d.key} due={d} currency={currency} account={d.accountId && d.kind !== 'credit_card' ? accountName[d.accountId] : undefined}
                  wide={i === 0 && dues.length % 2 === 1} />
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="mo-section" aria-labelledby="receipts-title">
        <div className="mo-wrap">
          <div className="mo-section-head">
            <h2 id="receipts-title" className="mo-h2">Latest receipts</h2>
            {days.length > 0 && <p>{spendingLine(days, currency)}</p>}
            <Link to="/transactions" className="mo-link">All entries</Link>
          </div>
          {days.length ? (
            <>
              <div className="mo-rail" />
              <div className="mo-receipts">
                {days.map((r) => <DayReceipt key={r.day} receipt={r} currency={currency} onOpen={setEditing} />)}
              </div>
            </>
          ) : <Empty>No entries yet. Press + at the top to write your first one.</Empty>}
        </div>
      </section>

      <Table />
      {editing && <TransactionDialog open onOpenChange={(o) => !o && setEditing(undefined)} transaction={editing} />}
    </>
  );
}

const weekday = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'long' });
};

function spendingLine(days: Receipt[], currency: string) {
  const spent = days.reduce((s, d) => s + d.spent, 0);
  if (!spent) return 'Nothing spent on these days.';
  const dear = days.reduce((a, b) => (b.spent > a.spent ? b : a));
  const start = `${formatMoney(spent, currency)} spent over ${days.length} ${days.length === 1 ? 'day' : 'days'}.`;
  return days.length > 1 ? `${start} ${weekday(dear.day)}, ${formatDayMonth(dear.day)}, was the dear one.` : start;
}

function DayReceipt({ receipt, currency, onOpen }: { receipt: Receipt; currency: string; onOpen: (t: Transaction) => void }) {
  const { day, items, spent } = receipt;
  const hidden = items.length - RECEIPT_LINES;
  return (
    <ReceiptPaper title={<>{weekday(day)}<small>{formatDayMonth(day)}</small></>}>
      <div className="mo-till">
        {items.slice(0, RECEIPT_LINES).map((t) => {
          const name = t.description || (t.type === 'transfer' ? 'Transfer' : 'No description');
          return (
            <button key={t.id} type="button" title={name} onClick={() => onOpen(t)}>
              <span>{name}</span>
              <span className={t.type === 'income' ? 'mo-good' : ''}>{t.type === 'income' ? '+' : ''}{t.amount.toLocaleString('en-IN')}</span>
            </button>
          );
        })}
        {hidden > 0 && <Link to="/transactions" className="mo-link">and {hidden} more</Link>}
      </div>
      <p className="mo-receipt-total"><span>Spent</span><b>{formatMoney(spent, currency)}</b></p>
    </ReceiptPaper>
  );
}

/** Budgets and the next goal, side by side on the table. */
function Table() {
  const { user } = useAuth();
  const currency = user?.default_currency || 'INR';
  const { data: budgets = [] } = useBudgets();
  const { data: categories = [] } = useCategories('expense');
  const { data: goals = [] } = useGoals();
  const { data: summary } = useReportsSummary('month');
  const active = budgets.filter((b) => b.is_active).slice(0, 5);
  const goal = goals.filter((g) => g.status === 'active')
    .sort((a, b) => (a.target_date ?? '9').localeCompare(b.target_date ?? '9'))[0];
  const name = Object.fromEntries(categories.map((c) => [c.id, c.name]));
  const perMonth = goal ? monthlyToReach(goal) : 0;

  return (
    <section className="mo-table" aria-labelledby="budgets-title">
      <div className="mo-wrap mo-table-row">
        <div>
          <div className="mo-section-head">
            <h2 id="budgets-title" className="mo-h2">What is left of each budget</h2>
            {active.length > 0 && <Link to="/budgets" className="mo-link">All budgets</Link>}
          </div>
          {active.length ? (
            <div className="mo-stacks">
              {active.map((b) => {
                const spent = b.category_id ? summary?.by_category[b.category_id] ?? 0 : summary?.totals.expense ?? 0;
                const left = b.amount_limit - spent;
                return (
                  <div key={b.id}>
                    <CoinStack left={coinsLeft(spent, b.amount_limit)} />
                    <p>{b.category_id ? name[b.category_id] || 'Category' : 'Everything'}</p>
                    <p>{left < 0 ? `${formatMoney(-left, currency)} over` : `${formatMoney(left, currency)} left`}</p>
                  </div>
                );
              })}
            </div>
          ) : <Empty action={<Button asChild variant="outline"><Link to="/budgets">Set a budget</Link></Button>}>Set a limit for food, travel or anything else, and a stack of ten coins shows what is left of it.</Empty>}
        </div>
        {goal && (
          <Link to="/goals" className="mo-jar">
            <span className="font-semibold">Saving for</span>
            <h3 className="mo-h2">{goal.name}</h3>
            <p className="mb-3 mt-1">{formatMoney(goal.current_amount, currency)} of {formatMoney(goal.target_amount, currency)}.{perMonth > 0 && ` Put in ${formatMoney(perMonth, currency)} a month and you get there.`}</p>
            <MoneyPot filled={goal.current_amount / goal.target_amount}>
              <text className="mo-pot-sum" x="160" y="180" textAnchor="middle">{formatMoney(goal.current_amount, currency)}</text>
            </MoneyPot>
          </Link>
        )}
      </div>
    </section>
  );
}
