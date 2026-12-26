/**
 * Bell showing dues inside the reminder window, each dismissable per occurrence.
 *
 * @module dues
 */
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Bell, AlertTriangle, CreditCard, Repeat, Landmark, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useBills, useCreditCardStatements, useLoans, usePendingLoanPayments, useRecurringRules } from '@/hooks/useMoneyData';
import { formatMoney, formatRelativeDay } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import { buildUpcomingItems, daysUntil, type UpcomingKind } from '@/lib/upcoming';
import { useDismissedReminders } from '@/hooks/useDismissedReminders';

const REMINDER_LOOKAHEAD_DAYS = 2; // "notify me 2 days before" - the user's own words

const KIND_ICON: Record<UpcomingKind, typeof Bell> = {
  loan: Landmark, bill: AlertTriangle, recurring: Repeat, credit_card: CreditCard,
};

export function NotificationsBell() {
  const { user } = useAuth();
  const currency = user?.default_currency || 'INR';
  const { data: bills = [] } = useBills();
  const { data: loans = [] } = useLoans();
  const { data: pendingPayments = [] } = usePendingLoanPayments();
  const { data: rules = [] } = useRecurringRules();
  const { data: cardStatements = [] } = useCreditCardStatements();
  const { isDismissed, dismiss, dismissAll } = useDismissedReminders();

  const allReminders = useMemo(() => {
    // auto_post rules settle themselves, so they need no reminder here. The
    // dashboard still lists them, being a full picture rather than a to-do.
    const nonAutoRules = rules.filter((r) => !r.auto_post);
    const autopayByCard = Object.fromEntries(cardStatements.map((s) => [s.account_id, s.autopay_enabled]));
    const items = buildUpcomingItems({ bills, loans, pendingPayments, rules: nonAutoRules, cardStatements });
    return items
      .filter((i) => daysUntil(i.dueDate) <= REMINDER_LOOKAHEAD_DAYS)
      .map((i) => i.kind === 'credit_card'
        ? { ...i, label: autopayByCard[i.key.replace('card-', '').split('@')[0]] ? `${i.label}, autopay has not run yet` : i.label }
        : i);
  }, [bills, loans, pendingPayments, rules, cardStatements]);

  // Keys embed the occurrence, so a dismissal hides only this one.
  const reminders = useMemo(
    () => allReminders.filter((r) => !isDismissed(r.key)).sort((x, y) => Number(y.overdue) - Number(x.overdue)),
    [allReminders, isDismissed],
  );

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="mo-icon" title="Reminders" aria-label={reminders.length ? `Reminders, ${reminders.length} waiting` : 'Reminders'}>
          <Bell aria-hidden="true" />
          {reminders.length > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-sm leading-none font-bold text-destructive-foreground">
              {reminders.length}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(23rem,calc(100vw-1.5rem))] p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <p className="mo-h3">Reminders</p>
            <p className="text-xs text-muted-foreground">Due now or within {REMINDER_LOOKAHEAD_DAYS} days</p>
          </div>
          {reminders.length > 0 && (
            <Button variant="ghost" size="sm" className="px-3" onClick={() => dismissAll(reminders.map((r) => r.key))}>
              Clear all
            </Button>
          )}
        </div>
        <div className="max-h-80 overflow-y-auto p-2">
          {reminders.length === 0 && <p className="px-2 py-4 text-center text-sm text-muted-foreground">You're all caught up.</p>}
          {reminders.map((r) => {
            const Icon = KIND_ICON[r.kind];
            return (
              <div key={r.key} className="group flex items-center justify-between gap-2 rounded-md px-2 py-2 text-sm hover:bg-muted">
                <Link to={r.href} className="flex min-w-0 flex-1 items-center gap-2">
                  <Icon className={`h-4 w-4 shrink-0 ${r.overdue ? 'text-destructive' : 'text-warning'}`} />
                  <span className="min-w-0">
                    <span className="block truncate">{r.label}</span>
                    {r.period && <span className="block truncate text-xs text-muted-foreground">for {r.period}</span>}
                  </span>
                </Link>
                <div className="shrink-0 text-right">
                  <p className="tabular-nums font-medium">{formatMoney(r.amount, currency)}</p>
                  <p className={`text-xs ${r.overdue ? 'text-destructive' : 'text-muted-foreground'}`}>{r.missed > 1 ? `${r.missed} missed` : formatRelativeDay(r.dueDate)}</p>
                </div>
                <button
                  className="mo-icon -mr-1 !h-9 !w-9"
                  onClick={() => dismiss(r.key)}
                  title={`Hide ${r.label}`}
                  aria-label={`Hide ${r.label}`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
