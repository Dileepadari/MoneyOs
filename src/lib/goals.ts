/**
 * What a goal still needs.
 *
 * @module goals
 */
import type { Goal } from './api';

const MONTH_MS = 1000 * 60 * 60 * 24 * 30;

/** What to put in each month to reach an active goal by its date. 0 when there is no date. @public */
export function monthlyToReach(goal: Pick<Goal, 'status' | 'target_date' | 'target_amount' | 'current_amount'>): number {
  if (goal.status !== 'active' || !goal.target_date) return 0;
  const months = Math.max(1, Math.round((new Date(goal.target_date).getTime() - Date.now()) / MONTH_MS));
  return Math.ceil(Math.max(0, goal.target_amount - goal.current_amount) / months);
}
