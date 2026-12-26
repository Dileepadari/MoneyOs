/**
 * The words and small sums on the home page: what to say about the balance, an
 * amount written out for a cheque, and spending gathered into daily receipts.
 *
 * Balances and totals still come from the server. This only groups and phrases
 * what it already sent.
 *
 * @module dashboard
 */
import type { Transaction } from './api';
import { formatMoney } from './format';
import type { UpcomingItem } from './upcoming';

const ONES = [
  '', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
  'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function below100(n: number): string {
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : '');
}

function words(n: number): string {
  const parts: string[] = [];
  const take = (size: number, name: string) => {
    const count = Math.floor(n / size);
    if (count) parts.push(`${count > 99 ? words(count) : below100(count)} ${name}`);
    n %= size;
  };
  take(10_000_000, 'crore');
  take(100_000, 'lakh');
  take(1_000, 'thousand');
  take(100, 'hundred');
  if (n) parts.push(`${parts.length ? 'and ' : ''}${below100(n)}`);
  return parts.join(' ');
}

/**
 * "Rupees thirty-nine thousand only", the way a cheque says it. Null for other
 * currencies, whose words and grouping differ.
 *
 * @public
 */
export function amountInWords(amount: number, currency = 'INR'): string | null {
  if (currency !== 'INR' || !Number.isFinite(amount) || amount < 0) return null;
  const paise = Math.round(amount * 100);
  const rupees = Math.floor(paise / 100);
  const rest = paise % 100;
  const main = rupees ? `Rupees ${words(rupees)}` : '';
  const small = rest ? `${main ? ' and ' : ''}${below100(rest)} paise` : '';
  const text = `${main}${small}` || 'Rupees zero';
  return `${text.charAt(0).toUpperCase()}${text.slice(1)} only`;
}

/** One sentence on whether the balance covers what is due. @public */
export function balanceLine(balance: number, dues: UpcomingItem[], currency: string, windowDays: number): string {
  const late = dues.filter((d) => d.overdue);
  const sum = (items: UpcomingItem[]) => items.reduce((s, d) => s + d.amount, 0);
  if (late.length) {
    const owed = sum(late);
    const first = late[0].label;
    return owed > balance
      ? `${formatMoney(owed, currency)} is overdue. That is ${formatMoney(owed - balance, currency)} more than you have, so start with ${first}.`
      : `${formatMoney(owed, currency)} is overdue. You can cover it and still have ${formatMoney(balance - owed, currency)}.`;
  }
  if (!dues.length) return `Nothing is due in the next ${windowDays} days.`;
  const soon = sum(dues);
  return soon > balance
    ? `${formatMoney(soon, currency)} is due in the next ${windowDays} days. You are ${formatMoney(soon - balance, currency)} short.`
    : `${formatMoney(soon, currency)} is due in the next ${windowDays} days. After that you have ${formatMoney(balance - soon, currency)}.`;
}

export interface Receipt {
  /** YYYY-MM-DD in the viewer's own time. */
  day: string;
  items: Transaction[];
  /** Spending only. Money moved between accounts or coming in is not a cost. */
  spent: number;
}

const localDay = (instant: string) => {
  const d = new Date(instant);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Entries gathered by day, newest first. @public */
export function byDay(transactions: Transaction[]): Receipt[] {
  const days = new Map<string, Transaction[]>();
  for (const t of transactions) {
    const day = localDay(t.occurred_at);
    const items = days.get(day);
    if (items) items.push(t);
    else days.set(day, [t]);
  }
  return [...days]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, items]) => ({
      day, items, spent: items.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
    }));
}

/** How many of ten coins are left of a limit. The last one goes only when it is all spent. @public */
export function coinsLeft(spent: number, limit: number): number {
  if (limit <= 0 || spent >= limit) return 0;
  return Math.max(1, Math.min(10, Math.round((1 - Math.max(0, spent) / limit) * 10)));
}
