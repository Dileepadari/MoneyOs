/**
 * What a payment read from a message becomes once it is confirmed.
 *
 * @module slips
 */
import type { CapturedPayment, CreateTransactionInput, TransactionType } from './api';

export interface Choice {
  type: TransactionType;
  account_id: string;
  transfer_to_account_id: string;
  category_id: string;
  description: string;
  /** Rupees. Only asked for when the message was in another currency. */
  amount: string;
}

export const startingChoice = (p: CapturedPayment): Choice => ({
  type: p.suggest.type,
  account_id: p.suggest.account_id ?? '',
  transfer_to_account_id: p.suggest.transfer_to_account_id ?? '',
  category_id: p.suggest.category_id ?? '',
  description: p.suggest.description,
  amount: p.currency === 'INR' ? String(p.amount) : '',
});

/** The one thing still to choose, in words, or nothing when it can go in. */
export function whatIsMissing(p: CapturedPayment, c: Choice): string | null {
  if (!(Number(c.amount) > 0)) return 'Say how much it was in rupees.';
  if (!c.account_id) return c.type === 'income' ? 'Pick the account it went into.' : 'Pick the account it came from.';
  if (c.type !== 'transfer') return null;
  if (!c.transfer_to_account_id) return 'Pick the account it went to.';
  return c.transfer_to_account_id === c.account_id ? 'Pick two different accounts.' : null;
}

export function entryFrom(p: CapturedPayment, c: Choice): CreateTransactionInput {
  const move = c.type === 'transfer';
  const entry: CreateTransactionInput = {
    type: c.type, amount: Number(c.amount), currency: 'INR', description: c.description.trim(), account_id: c.account_id,
    transfer_to_account_id: move ? c.transfer_to_account_id : undefined,
    category_id: move ? undefined : c.category_id || undefined,
    notes: p.currency === 'INR' ? undefined : `${p.currency} ${p.amount}`,
  };
  // An entry that is being corrected keeps its own time, and loses the category it had as spending.
  return p.fix ? { ...entry, category_id: null as unknown as undefined } : { ...entry, occurred_at: p.happened_at };
}

/** "hdfc:1234" as a person would say it. */
export function bankName(key: string | null): string | null {
  if (!key) return null;
  const [bank, tail] = key.split(':');
  const SHORT = new Set(['hdfc', 'icici', 'sbi', 'idfc', 'pnb', 'bob', 'rbl', 'au']);
  const name = (bank ?? '').split(' ').map((w) => (SHORT.has(w) ? w.toUpperCase() : w === 'fampay' ? 'FamPay' : w.charAt(0).toUpperCase() + w.slice(1))).join(' ').replace(/ (Debit )?Card$/, (x) => x.toLowerCase());
  return tail ? `${name} ending ${tail}` : name;
}
