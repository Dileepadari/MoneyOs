import { describe, expect, it } from 'vitest';
import { bankName, entryFrom, startingChoice, whatIsMissing } from './slips';
import type { CapturedPayment } from './api';

const pay = (x: Partial<CapturedPayment> = {}): CapturedPayment => ({
  id: 'p', kind: 'expense', amount: 250, currency: 'INR', party: 'SWIGGY', body: null, happened_at: '2026-12-26T08:00:00Z', seen_in: ['My phone'],
  from_key: 'hdfc:1234', to_key: null, paired: false, fix: null, maybe: null, ready: false,
  suggest: { type: 'expense', account_id: 'a', transfer_to_account_id: null, category_id: 'c', description: 'Swiggy' }, ...x,
});

describe('payments read from messages', () => {
  it('become an entry at the time they happened', () => {
    expect(entryFrom(pay(), startingChoice(pay()))).toMatchObject({ type: 'expense', amount: 250, account_id: 'a', category_id: 'c', occurred_at: '2026-12-26T08:00:00Z' });
  });
  it('ask for what is missing, one thing at a time', () => {
    const c = startingChoice(pay());
    expect(whatIsMissing(pay(), c)).toBeNull();
    expect(whatIsMissing(pay(), { ...c, account_id: '' })).toMatch(/came from/);
    expect(whatIsMissing(pay(), { ...c, type: 'transfer' })).toMatch(/went to/);
    expect(whatIsMissing(pay(), { ...c, type: 'transfer', transfer_to_account_id: 'a' })).toMatch(/two different/);
  });
  it('never count dollars as rupees', () => {
    const p = pay({ currency: 'USD', amount: 20 });
    expect(whatIsMissing(p, startingChoice(p))).toMatch(/rupees/);
    expect(entryFrom(p, { ...startingChoice(p), amount: '1700' })).toMatchObject({ amount: 1700, notes: 'USD 20' });
  });
  it('turning an entry into a transfer drops its category and keeps its time', () => {
    const p = pay({ fix: 't', suggest: { type: 'transfer', account_id: 'a', transfer_to_account_id: 'b', category_id: null, description: 'Moved' } });
    const e = entryFrom(p, startingChoice(p));
    expect(e.category_id).toBeNull();
    expect(e).not.toHaveProperty('occurred_at');
  });
  it('name accounts the way people do', () => {
    expect([bankName('hdfc:1234'), bankName('icici card:9001'), bankName('fampay'), bankName(null)]).toEqual(['HDFC ending 1234', 'ICICI card ending 9001', 'FamPay', null]);
  });
});
