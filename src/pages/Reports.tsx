/**
 * Income against expense, spend by category, and budget against actual, over a chosen range.
 *
 * @module reporting
 */
import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useCategories, useReportsSummary } from '@/hooks/useMoneyData';
import { useAuth } from '@/contexts/AuthContext';
import { formatMoney, formatDayMonth } from '@/lib/format';
import { PageHead } from '@/components/money/parts';
import { ReportsSkeleton } from '@/components/skeletons/pages';
import { UNCATEGORIZED_KEY } from '@/lib/api';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';

const PIE_COLORS = ['#f0a01e', '#0f7f8c', '#c22a66', '#6a4bb5', '#e2744a', '#4b93cf', '#6f9a3a', '#a8651b', '#d58bb4', '#3e4a9a'];
// Uncategorised spend keeps a neutral grey rather than borrowing a palette colour.
const UNCATEGORIZED_COLOR = '#9a99ad';

const compact = (n: number) => n.toLocaleString('en-IN', { notation: 'compact', maximumFractionDigits: 1 });

export default function Reports() {
  const { user } = useAuth();
  const currency = user?.default_currency || 'INR';
  const [range, setRange] = useState<'day' | 'week' | 'month' | 'year'>('month');
  const { data: summary, isLoading } = useReportsSummary(range);
  const { data: categories = [] } = useCategories('expense');

  // Longer ranges arrive bucketed by month, so the axis labels differ.
  const byMonth = summary?.range.granularity === 'month';
  const formatBucket = (d: string) => (byMonth ? formatDayMonth(`${d}-01`).replace(/^\d+\s/, '') : String(Number(d.slice(8))));

  const categoryName = Object.fromEntries(categories.map((c) => [c.id, c.name]));
  const categoryData = Object.entries(summary?.by_category ?? {})
    .map(([id, amount]) => ({
      id,
      name: id === UNCATEGORIZED_KEY ? 'Uncategorized' : categoryName[id] || 'Other',
      value: amount,
    }))
    .sort((a, b) => b.value - a.value)
    .map((c, i) => ({ ...c, color: c.id === UNCATEGORIZED_KEY ? UNCATEGORIZED_COLOR : PIE_COLORS[i % PIE_COLORS.length] }));

  const uncategorized = summary?.by_category?.[UNCATEGORIZED_KEY] ?? 0;

  return (
    <>
      <PageHead
        title="Reports"
        actions={(
          <Tabs value={range} onValueChange={(v) => setRange(v as typeof range)}>
            <TabsList className="text-foreground">
              <TabsTrigger value="day">Day</TabsTrigger>
              <TabsTrigger value="week">Week</TabsTrigger>
              <TabsTrigger value="month">Month</TabsTrigger>
              <TabsTrigger value="year">Year</TabsTrigger>
            </TabsList>
          </Tabs>
        )}
      >
        Where your money went.
      </PageHead>
      <div className="mo-wrap mo-page mo-stack">
      {isLoading ? <ReportsSkeleton /> : (
      <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <SummaryTile label="In" value={formatMoney(summary?.totals.income ?? 0, currency)} tone="success" />
        <SummaryTile label="Out" value={formatMoney(summary?.totals.expense ?? 0, currency)} tone="destructive" />
        <SummaryTile label="Left over" value={formatMoney(summary?.totals.net ?? 0, currency)} />
        <SummaryTile label="With others" value={formatMoney(summary?.totals.group_expense_total ?? 0, currency)} />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>In and out</CardTitle></CardHeader>
          <CardContent className="h-72">
            {summary && summary.trend.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.trend}>
                  <XAxis dataKey="date" tickFormatter={formatBucket} tick={{ fontSize: 15, fill: 'var(--mo-ink)' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 15, fill: 'var(--mo-ink)' }} axisLine={false} tickLine={false} width={58} tickFormatter={compact} />
                  <Tooltip cursor={{ fill: 'hsl(var(--muted))' }} labelFormatter={formatBucket} formatter={(v: number) => formatMoney(v, currency)} contentStyle={{ background: 'hsl(var(--card))', border: '2px solid var(--mo-line)', borderRadius: 3, fontSize: 16, color: 'var(--mo-ink)' }} itemStyle={{ color: 'var(--mo-ink)' }} />
                  <Bar name="In" dataKey="income" fill="hsl(var(--success))" radius={[2, 2, 0, 0]} />
                  <Bar name="Out" dataKey="expense" fill="hsl(var(--destructive))" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : <EmptyChart />}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Spend by category</CardTitle></CardHeader>
          <CardContent className="h-72">
            {categoryData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  {/* paddingAngle > 0 with exactly one slice makes Recharts draw a
                      degenerate sliver instead of a full ring - only pad when there's
                      more than one category to actually separate. */}
                  <Pie data={categoryData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={55} outerRadius={90} paddingAngle={categoryData.length > 1 ? 2 : 0}>
                    {categoryData.map((c) => <Cell key={c.id} fill={c.color} />)}
                  </Pie>
                  <Tooltip formatter={(v: number) => formatMoney(v, currency)} contentStyle={{ background: 'hsl(var(--card))', border: '2px solid var(--mo-line)', borderRadius: 3, fontSize: 16, color: 'var(--mo-ink)' }} itemStyle={{ color: 'var(--mo-ink)' }} />
                </PieChart>
              </ResponsiveContainer>
            ) : <EmptyChart />}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Category breakdown</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {categoryData.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-2">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: c.color }} />
                {c.name}
              </div>
              <span className="tabular-nums font-medium">{formatMoney(c.value, currency)}</span>
            </div>
          ))}
          {categoryData.length === 0 && <p className="text-sm text-muted-foreground">Nothing spent in this period yet.</p>}
          {uncategorized > 0 && (
            <p className="pt-1 text-xs text-muted-foreground">
              {formatMoney(uncategorized, currency)} of this has no category. Set one on those entries, or on the subscription that posts them, to split it out.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Against your budgets</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {(summary?.budgets ?? []).map((b) => {
            const pct = Math.min(100, Math.round((b.spent / b.amount_limit) * 100));
            return (
              <div key={b.id} className="text-sm">
                <div className="mb-1 flex justify-between gap-4">
                  <span>{b.category_id ? categoryName[b.category_id] || 'Category' : 'Overall'}</span>
                  <span className={b.spent > b.amount_limit ? 'text-destructive' : 'text-muted-foreground'}>
                    {formatMoney(b.spent, currency)} / {formatMoney(b.amount_limit, currency)}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div className={`h-full ${b.spent > b.amount_limit ? 'bg-destructive' : 'bg-primary'}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
          {(summary?.budgets ?? []).length === 0 && <p className="text-sm text-muted-foreground">No active budgets to compare.</p>}
        </CardContent>
      </Card>
      </>
      )}
      </div>
    </>
  );
}

function SummaryTile({ label, value, tone }: { label: string; value: string; tone?: 'success' | 'destructive' }) {
  return (
    <div className="mo-tile">
      <p className="font-semibold">{label}</p>
      <p className={`mo-entry-sum whitespace-normal break-words ${tone === 'success' ? 'mo-good' : tone === 'destructive' ? 'mo-late' : ''}`}>{value}</p>
    </div>
  );
}

function EmptyChart() {
  return <p className="flex h-full items-center justify-center text-sm text-muted-foreground">Nothing to show yet.</p>;
}
