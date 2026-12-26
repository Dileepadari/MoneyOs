import { describe, expect, it } from 'vitest';
import type { Transaction } from './api';
import { amountInWords, balanceLine, byDay, coinsLeft } from './story';
import type { UpcomingItem } from './upcoming';

const due = (over: Partial<UpcomingItem>) => ({ label: 'PG Rent', amount: 100, overdue: false, missed: 0, ...over }) as UpcomingItem;

describe('an amount in words', () => {
  it('counts the Indian way', () => {
    expect(amountInWords(39_000)).toBe('Rupees thirty-nine thousand only');
    expect(amountInWords(3_930)).toBe('Rupees three thousand nine hundred and thirty only');
    expect(amountInWords(1_25_00_001)).toBe('Rupees one crore twenty-five lakh and one only');
    expect(amountInWords(12)).toBe('Rupees twelve only');
  });
  it('says the paise, and rounds them like money', () => {
    expect(amountInWords(99.5)).toBe('Rupees ninety-nine and fifty paise only');
    expect(amountInWords(0.1 + 0.2)).toBe('Thirty paise only');
    expect(amountInWords(0)).toBe('Rupees zero only');
  });
  it('keeps to rupees', () => {
    expect(amountInWords(100, 'USD')).toBeNull();
    expect(amountInWords(NaN)).toBeNull();
  });
});

describe('the line under the balance', () => {
  it('says how far short you are, and where to start', () => {
    expect(balanceLine(13_218, [due({ overdue: true, amount: 42_930 })], 'INR', 15))
      .toBe('₹42,930 is overdue. That is ₹29,712 more than you have, so start with PG Rent.');
  });
  it('says what is left when you can pay', () => {
    expect(balanceLine(500, [due({ overdue: true })], 'INR', 15)).toContain('still have ₹400');
    expect(balanceLine(500, [due({})], 'INR', 15)).toContain('After that you have ₹400');
    expect(balanceLine(50, [due({})], 'INR', 15)).toContain('You are ₹50 short');
  });
  it('is calm when nothing is due', () => {
    expect(balanceLine(500, [], 'INR', 15)).toBe('Nothing is due in the next 15 days.');
  });
});

describe('daily receipts', () => {
  const tx = (id: string, day: number, type: string, amount: number) =>
    ({ id, type, amount, occurred_at: new Date(2026, 11, day, 12).toISOString() }) as Transaction;
  it('add up only what was spent', () => {
    const [first, second] = byDay([tx('a', 24, 'expense', 100), tx('b', 25, 'income', 900), tx('c', 25, 'expense', 40), tx('d', 25, 'transfer', 500)]);
    expect([first.day, first.spent, first.items.length]).toEqual(['2026-12-25', 40, 3]);
    expect([second.day, second.spent]).toEqual(['2026-12-24', 100]);
  });
});

describe('coins left', () => {
  it('goes from ten to none', () => {
    expect(coinsLeft(0, 1000)).toBe(10);
    expect(coinsLeft(500, 1000)).toBe(5);
    expect(coinsLeft(999, 1000)).toBe(1);
    expect(coinsLeft(1000, 1000)).toBe(0);
    expect(coinsLeft(2000, 1000)).toBe(0);
    expect(coinsLeft(10, 0)).toBe(0);
  });
});
