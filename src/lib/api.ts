/**
 * The only way the app talks to the backend.
 *
 * Every read and write goes through the `moneyos` edge function rather than
 * hitting PostgREST directly, so authorisation and balance arithmetic live in
 * exactly one place. See DEVDOC "Architecture overview".
 *
 * @module api
 */

import { GATEWAY_URL, session } from './session';

const FUNCTIONS_BASE = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/moneyos`;

/** The session itself is over, as opposed to the server being in trouble. @public */
export class SignedOutError extends Error {}

async function call(path: string, init: RequestInit = {}) {
  const token = await session.getAccessToken();
  const res = await fetch(`${FUNCTIONS_BASE}${path}`, {
    ...init,
    headers: {
      ...(init.headers || {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  if (res.status === 401) {
    // The shared session handles its own refresh; a 401 here means it is truly
    // over, so let it fall through as an error the UI reports.
    throw new SignedOutError('Your session has expired. Please log in again.');
  }

  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body;
}

function jsonCall(path: string, method: string, body?: unknown) {
  return call(path, { method, headers: { 'Content-Type': 'application/json' }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
}

/**
 * Minutes east of UTC, 330 for IST.
 *
 * Sent with every date-bucketed request. The server runs on UTC but every
 * "today" and "this month" is a calendar date in the user's own zone, so
 * without this a 1am expense falls into yesterday.
 *
 * @public
 */
export const tzOffsetMinutes = () => -new Date().getTimezoneOffset();

// --- Types ------------------------------------------------------------

export type AccountType = 'cash' | 'bank' | 'card' | 'upi' | 'wallet' | 'savings' | 'credit';
export type TransactionType = 'expense' | 'income' | 'transfer';
export type CategoryKind = 'expense' | 'income';
export type PaymentMethodCategory = 'cash' | 'upi' | 'card' | 'bank' | 'other';
export type RecurringFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type LoanStatus = 'active' | 'closed';
export type PaymentStatus = 'pending' | 'paid' | 'overdue' | 'skipped';
export type BudgetPeriod = 'weekly' | 'monthly' | 'yearly';
export type GoalStatus = 'active' | 'completed' | 'archived';

export interface User {
  id: string;
  email?: string;
  username: string;
  display_name: string;
  avatar_url?: string | null;
  default_currency: string;
  created_at?: string;
}

export interface Account {
  id: string;
  user_id: string;
  name: string;
  type: AccountType;
  currency: string;
  opening_balance: number;
  current_balance: number;
  color: string | null;
  icon: string | null;
  is_archived: boolean;
  sort_order: number;
  // Credit card terms, meaningful only when type is 'credit'. Spending on a
  // card drives current_balance negative through the ordinary expense path;
  // these fields describe the card's own cycle on top of that. statement_day
  // closes a cycle, due_day is when that closed cycle must be paid.
  credit_limit: number | null;
  statement_day: number | null;
  due_day: number | null;
  autopay_enabled: boolean;
  autopay_account_id: string | null;
  autopay_last_run: string | null;
  last_settled_statement: string | null;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  user_id: string | null;
  name: string;
  kind: CategoryKind;
  icon: string | null;
  color: string | null;
  parent_category_id: string | null;
  is_system: boolean;
  sort_order: number;
}

export interface PaymentMethod {
  id: string;
  user_id: string | null;
  name: string;
  category: PaymentMethodCategory;
  icon: string | null;
  is_system: boolean;
  sort_order: number;
}

export interface Transaction {
  id: string;
  user_id: string;
  account_id: string;
  transfer_to_account_id: string | null;
  category_id: string | null;
  payment_method_id: string | null;
  recurring_rule_id: string | null;
  type: TransactionType;
  amount: number;
  currency: string;
  description: string;
  notes: string | null;
  tags: string[];
  occurred_at: string;
  attachment_url: string | null;
  is_group_expense: boolean;
  group_reason: string | null;
  group_total_amount: number | null;
  group_participant_count: number | null;
  created_at: string;
  updated_at: string;
}

export interface RecurringRule {
  id: string;
  user_id: string;
  name: string;
  type: TransactionType;
  category_id: string | null;
  account_id: string;
  payment_method_id: string | null;
  amount: number;
  currency: string;
  frequency: RecurringFrequency;
  interval_count: number;
  start_date: string;
  end_date: string | null;
  next_run_date: string;
  auto_post: boolean;
  is_active: boolean;
  notes: string | null;
  last_run_date: string | null;
  // Which cycle was last posted ("paid for August"), as opposed to
  // last_run_date's "posted on the 2nd".
  last_posted_period: string | null;
}

export interface Loan {
  id: string;
  user_id: string;
  name: string;
  lender_name: string | null;
  principal_amount: number;
  interest_rate: number;
  tenure_months: number;
  emi_amount: number;
  start_date: string;
  account_id: string;
  category_id: string | null;
  status: LoanStatus;
  notes: string | null;
}

export interface LoanPayment {
  id: string;
  loan_id: string;
  user_id: string;
  installment_number: number;
  due_date: string;
  principal_component: number;
  interest_component: number;
  remaining_balance: number;
  status: PaymentStatus;
  paid_date: string | null;
  transaction_id: string | null;
}

export interface Budget {
  id: string;
  user_id: string;
  category_id: string | null;
  period: BudgetPeriod;
  amount_limit: number;
  start_date: string;
  rollover: boolean;
  is_active: boolean;
}

export interface Goal {
  id: string;
  user_id: string;
  name: string;
  target_amount: number;
  current_amount: number;
  target_date: string | null;
  linked_account_id: string | null;
  icon: string | null;
  color: string | null;
  status: GoalStatus;
  notes: string | null;
}

export interface Bill {
  id: string;
  user_id: string;
  name: string;
  amount: number;
  due_date: string;
  category_id: string | null;
  recurring_rule_id: string | null;
  is_paid: boolean;
  paid_transaction_id: string | null;
  reminder_days_before: number;
  notes: string | null;
}

/**
 * One card's current billing cycle, computed server-side.
 *
 * `amount_due` is what the closed statement demands by `due_date`.
 * `unbilled_spend` is everything swiped since it closed, which belongs to next
 * month's bill however large it already is.
 *
 * @module credit-cards
 */
export interface CreditCardStatement {
  account_id: string;
  name: string;
  currency: string;
  statement_day: number | null;
  due_day: number | null;
  period_start: string | null;
  statement_date: string | null;
  due_date: string | null;
  next_statement_date: string | null;
  next_due_date: string | null;
  statement_balance: number;
  amount_due: number;
  cycle_spend: number;
  unbilled_spend: number;
  paid_since_statement: number;
  current_balance: number;
  credit_limit: number | null;
  owed: number;
  autopay_enabled: boolean;
  settled: boolean;
}

export interface ReportsSummary {
  range: { range: string; start: string; end: string; granularity: 'day' | 'month' };
  totals: { income: number; expense: number; net: number; group_expense_total: number };
  by_category: Record<string, number>;
  trend: Array<{ date: string; income: number; expense: number }>;
  net_worth: number;
  total_balance: number;
  loan_outstanding: number;
  budgets: Array<Budget & { spent: number }>;
}

// --- Auth ---------------------------------------------------------------

export const auth = {
  signup: (email: string, username: string, password: string, display_name?: string): Promise<{ token: string; user: User }> =>
    jsonCall('/auth/signup', 'POST', { email, username, password, display_name }),

  login: (username: string, password: string): Promise<{ token: string; user: User }> =>
    jsonCall('/auth/login', 'POST', { username, password }),

  me: async (): Promise<User> => (await call('/auth/me')).user,

  updateMe: async (patch: Partial<Pick<User, 'display_name' | 'avatar_url' | 'default_currency'>>): Promise<User> =>
    (await jsonCall('/auth/me', 'PATCH', patch)).user,
};

// --- Generic data gateway -------------------------------------------------

type DataTable = 'categories' | 'payment_methods' | 'accounts' | 'recurring_rules' | 'loans' | 'budgets' | 'goals' | 'bills' | 'attachments' | 'loan_payments';

async function dataSelect<T>(table: DataTable, opts: { filters?: Record<string, unknown>; order?: string; limit?: number } = {}): Promise<T[]> {
  return (await jsonCall('/data', 'POST', { table, operation: 'select', ...opts })).data;
}
async function dataInsert<T>(table: DataTable, payload: unknown): Promise<T> {
  return (await jsonCall('/data', 'POST', { table, operation: 'insert', payload })).data;
}
async function dataUpdate<T>(table: DataTable, id: string, payload: unknown): Promise<T> {
  return (await jsonCall('/data', 'POST', { table, operation: 'update', id, payload })).data;
}
async function dataDelete(table: DataTable, id: string): Promise<void> {
  await jsonCall('/data', 'POST', { table, operation: 'delete', id });
}

export const categories = {
  list: (kind?: CategoryKind) => dataSelect<Category>('categories', { filters: kind ? { kind } : undefined, order: 'sort_order.asc' }),
  create: (payload: Partial<Category>) => dataInsert<Category>('categories', payload),
  update: (id: string, payload: Partial<Category>) => dataUpdate<Category>('categories', id, payload),
  remove: (id: string) => dataDelete('categories', id),
};

export const paymentMethods = {
  list: () => dataSelect<PaymentMethod>('payment_methods', { order: 'sort_order.asc' }),
  create: (payload: Partial<PaymentMethod>) => dataInsert<PaymentMethod>('payment_methods', payload),
  update: (id: string, payload: Partial<PaymentMethod>) => dataUpdate<PaymentMethod>('payment_methods', id, payload),
  remove: (id: string) => dataDelete('payment_methods', id),
};

export const accounts = {
  list: () => dataSelect<Account>('accounts', { order: 'sort_order.asc' }),
  create: (payload: Partial<Account>) => dataInsert<Account>('accounts', payload),
  update: (id: string, payload: Partial<Account>) => dataUpdate<Account>('accounts', id, payload),
  remove: (id: string) => dataDelete('accounts', id),
  transfer: (from_account_id: string, to_account_id: string, amount: number, description?: string): Promise<{ data: Transaction }> =>
    jsonCall('/accounts/transfer', 'POST', { from_account_id, to_account_id, amount, description }),
};

export const recurringRules = {
  list: () => dataSelect<RecurringRule>('recurring_rules', { order: 'next_run_date.asc' }),
  create: (payload: Partial<RecurringRule>) => dataInsert<RecurringRule>('recurring_rules', payload),
  update: (id: string, payload: Partial<RecurringRule>) => dataUpdate<RecurringRule>('recurring_rules', id, payload),
  remove: (id: string) => dataDelete('recurring_rules', id),
  /**
   * Marks the current cycle paid: posts one transaction and advances the
   * schedule by one interval.
   *
   * @param period The cycle the caller believes it is settling. The server
   *   returns 409 if the rule already moved past it, so a double click cannot
   *   post two cycles.
   * @param onDueDate Records the payment on the day it was due instead of today.
   */
  post: (id: string, period?: string, onDueDate = false): Promise<{ data: RecurringRule; transaction: Transaction }> =>
    jsonCall(`/recurring_rules/${id}/post?tz_offset=${tzOffsetMinutes()}`, 'POST', { period, on_due_date: onDueDate }),
};

export const creditCards = {
  statements: (): Promise<CreditCardStatement[]> =>
    call(`/credit-cards/statements?tz_offset=${tzOffsetMinutes()}`).then((r) => r.data),
};

/** Catch-up pass run once per app load, standing in for a cron job. @public */
export const processDue = {
  run: (): Promise<{ posted_recurring: Transaction[]; autopay_settled: Transaction[] }> =>
    jsonCall(`/process-due?tz_offset=${tzOffsetMinutes()}`, 'POST'),
};

export const budgets = {
  list: () => dataSelect<Budget>('budgets'),
  create: (payload: Partial<Budget>) => dataInsert<Budget>('budgets', payload),
  update: (id: string, payload: Partial<Budget>) => dataUpdate<Budget>('budgets', id, payload),
  remove: (id: string) => dataDelete('budgets', id),
};

export const goals = {
  list: () => dataSelect<Goal>('goals'),
  create: (payload: Partial<Goal>) => dataInsert<Goal>('goals', payload),
  update: (id: string, payload: Partial<Goal>) => dataUpdate<Goal>('goals', id, payload),
  remove: (id: string) => dataDelete('goals', id),
};

export const bills = {
  list: () => dataSelect<Bill>('bills', { order: 'due_date.asc' }),
  create: (payload: Partial<Bill>) => dataInsert<Bill>('bills', payload),
  update: (id: string, payload: Partial<Bill>) => dataUpdate<Bill>('bills', id, payload),
  remove: (id: string) => dataDelete('bills', id),
};

// --- Transactions (dedicated, balance-affecting routes) --------------------

export interface CreateTransactionInput {
  account_id: string;
  transfer_to_account_id?: string;
  category_id?: string;
  payment_method_id?: string;
  type: TransactionType;
  amount: number;
  currency?: string;
  description?: string;
  notes?: string;
  tags?: string[];
  occurred_at?: string;
  is_group_expense?: boolean;
  group_reason?: string;
  group_total_amount?: number;
  group_participant_count?: number;
}

export const transactions = {
  list: (params: { from?: string; to?: string; account_id?: string; category_id?: string; type?: TransactionType; search?: string; limit?: number } = {}): Promise<Transaction[]> => {
    const usp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined) usp.set(k, String(v));
    return call(`/transactions?${usp.toString()}`).then((r) => r.data);
  },
  create: (payload: CreateTransactionInput): Promise<Transaction> => jsonCall('/transactions', 'POST', payload).then((r) => r.data),
  update: (id: string, payload: Partial<CreateTransactionInput>): Promise<Transaction> => jsonCall(`/transactions/${id}`, 'PATCH', payload).then((r) => r.data),
  remove: (id: string): Promise<void> => jsonCall(`/transactions/${id}`, 'DELETE').then(() => undefined),
};

// --- Loans / EMI -----------------------------------------------------------

export interface CreateLoanInput {
  name: string;
  lender_name?: string;
  principal_amount: number;
  interest_rate?: number;
  tenure_months: number;
  emi_amount: number;
  start_date: string;
  account_id: string;
  category_id?: string;
  notes?: string;
}

export const loans = {
  list: () => dataSelect<Loan>('loans'),
  create: (payload: CreateLoanInput): Promise<{ data: Loan; schedule: LoanPayment[] }> => jsonCall('/loans', 'POST', payload),
  /**
   * Dedicated route rather than the generic gateway: changing principal, rate,
   * tenure, EMI or start date regenerates the unpaid tail of the schedule.
   */
  update: (id: string, payload: Partial<CreateLoanInput>): Promise<{ data: Loan; schedule?: LoanPayment[] }> => jsonCall(`/loans/${id}`, 'PATCH', payload),
  remove: (id: string) => dataDelete('loans', id),
  schedule: (loanId: string): Promise<LoanPayment[]> => call(`/loans/${loanId}/schedule`).then((r) => r.data),
  payInstallment: (loanId: string, paymentId: string, onDueDate = false): Promise<{ data: LoanPayment; transaction: Transaction }> =>
    jsonCall(`/loans/${loanId}/payments/${paymentId}/pay?tz_offset=${tzOffsetMinutes()}`, 'POST', { on_due_date: onDueDate }),
  /** Every unpaid instalment across all loans, in one query rather than one per loan. */
  pendingPayments: () => dataSelect<LoanPayment>('loan_payments', { filters: { status: 'neq.paid' }, order: 'due_date.asc' }),
};

// --- Reports -----------------------------------------------------------

/** Bucket key for expenses with no category. Real spend, so it stays in the chart. @public */
export const UNCATEGORIZED_KEY = 'uncategorized';

export const reports = {
  summary: (range: 'day' | 'week' | 'month' | 'year' | 'custom' = 'month', start?: string, end?: string): Promise<ReportsSummary> => {
    const usp = new URLSearchParams({ range, tz_offset: String(tzOffsetMinutes()) });
    if (start) usp.set('start', start);
    if (end) usp.set('end', end);
    return call(`/reports/summary?${usp.toString()}`);
  },
};

// --- Receipts ---------------------------------------------------------

/** Receipts are private: the gateway keeps them and only sends one back to the
 *  person who attached it. A transaction stores the key, not a link. */
export const receipts = {
  attach: async (file: File): Promise<string> => {
    const res = await gatewayCall('/receipts', { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
    return (await res.json()).key as string;
  },
  open: async (key: string): Promise<Blob> => (await gatewayCall(`/receipts/${key.split('/').pop()}`)).blob(),
};

async function gatewayCall(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await session.getAccessToken();
  const res = await fetch(`${GATEWAY_URL}/apps/moneyos${path}`, {
    ...init,
    credentials: 'include',
    headers: { ...(init.headers || {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  if (res.status === 401) throw new SignedOutError('Your session has expired. Please log in again.');
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || body.error || `Request failed (${res.status})`);
  }
  return res;
}

// --- Payments read from messages ----------------------------------------

/** A payment a bank, card or wallet message told of, waiting for a yes. */
export interface CapturedPayment {
  id: string;
  kind: 'expense' | 'income' | 'refund' | 'card_payment' | 'cash' | 'topup';
  amount: number;
  currency: string;
  party: string | null;
  /** What the message said, with balances and long numbers cut out. */
  body: string | null;
  happened_at: string;
  seen_in: string[];
  from_key: string | null;
  to_key: string | null;
  /** Two messages, money out of one account and into another, shown as one move. */
  paired: boolean;
  /** An entry already made from the first half, which should have been a transfer. */
  fix: string | null;
  /** A typed entry that looks like the same payment. */
  maybe: { id: string; description: string; occurred_at: string } | null;
  /** The account and the shop were both confirmed before. */
  ready: boolean;
  suggest: { type: TransactionType; account_id: string | null; transfer_to_account_id: string | null; category_id: string | null; description: string };
}
export interface UnreadMessage { id: string; body: string | null; happened_at: string; seen_in: string[] }
export interface CaptureSource { id: string; name: string; kind: 'phone' | 'email'; last_seen_at: string | null }
/** An account whose messages are thrown away. `tail` is its last digits. */
export interface IgnoredAccount { tail: string; name: string }

const gatewayJson = async (path: string, method = 'GET', body?: unknown) =>
  (await gatewayCall(path, { method, ...(body !== undefined ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) })).json();

export const captured = {
  list: (): Promise<{ waiting: CapturedPayment[]; unread: UnreadMessage[] }> => gatewayJson('/capture'),
  ignore: (id: string): Promise<void> => gatewayJson(`/capture/${id}/ignore`, 'POST'),
  split: (id: string): Promise<void> => gatewayJson(`/capture/${id}/split`, 'POST'),
  /** Ties it to an entry that is already there. */
  sameAs: (id: string, transactionId: string): Promise<void> => gatewayJson(`/capture/${id}/added`, 'POST', { transaction_id: transactionId }),
  /**
   * Turns it into an entry. It is taken first, so a second tap or a second
   * device cannot add the same payment twice.
   */
  add: async (p: CapturedPayment, entry: CreateTransactionInput): Promise<void> => {
    await gatewayJson(`/capture/${p.id}/claim`, 'POST');
    let id: string;
    try {
      id = (p.fix ? await transactions.update(p.fix, entry) : await transactions.create(entry)).id;
    } catch (err) {
      await gatewayJson(`/capture/${p.id}/release`, 'POST').catch(() => undefined);
      throw err;
    }
    // The entry exists now. Losing this call would only leave the payment waiting, so it gets a second try.
    await captured.sameAs(p.id, id).catch(() => captured.sameAs(p.id, id));
  },
  sources: (): Promise<{ sources: CaptureSource[]; ignored?: IgnoredAccount[] }> => gatewayJson('/capture/sources'),
  ignoreAccount: (number: string, name: string): Promise<{ ignored: IgnoredAccount; cleared: number }> => gatewayJson('/capture/ignored', 'POST', { number, name }),
  hearAccount: (tail: string): Promise<void> => gatewayJson(`/capture/ignored/${tail}`, 'DELETE'),
  addSource: (name: string, kind: CaptureSource['kind']): Promise<{ source: CaptureSource; token: string }> => gatewayJson('/capture/sources', 'POST', { name, kind }),
  removeSource: (id: string): Promise<void> => gatewayJson(`/capture/sources/${id}`, 'DELETE'),
};

/** Where a phone or a mailbox sends what the bank said. */
export const CAPTURE_URL = `${GATEWAY_URL}/apps/moneyos/capture/in`;
