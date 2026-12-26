import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent } from '@/components/ui/card';
import { StatTileGridSkeleton, ProgressCardGridSkeleton, ListSkeleton, PanelSkeleton, ChartPanelSkeleton, CardGridSkeleton } from './primitives';

// One skeleton per page, each roughly mirroring that page's real layout so
// the loading state doesn't feel like a different, jarring screen - the
// header/title/action button still render immediately, only the
// data-dependent body is replaced.

export function DashboardSkeleton() {
  return (
    <div aria-busy="true">
      <div className="mo-cover">
        <div className="mo-wrap space-y-4 py-8">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-20 w-72 max-w-full" />
          <Skeleton className="h-6 w-96 max-w-full" />
          <Skeleton className="h-11 w-44" />
        </div>
      </div>
      <div className="mo-wrap mo-page mo-stack">
        <Skeleton className="h-10 w-64 max-w-full" />
        <div className="mo-cheques"><Skeleton className="h-52" /><Skeleton className="h-52" /></div>
      </div>
    </div>
  );
}

export function TransactionsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        <Skeleton className="h-10 flex-1 min-w-[200px] rounded-md" />
        <Skeleton className="h-10 w-36 rounded-md" />
        <Skeleton className="h-10 w-40 rounded-md" />
        <Skeleton className="h-10 w-40 rounded-md" />
      </div>
      <div className="space-y-6">
        <div>
          <Skeleton className="mb-2 h-4 w-40" />
          <Card><CardContent className="p-0"><ListSkeleton count={3} /></CardContent></Card>
        </div>
        <div>
          <Skeleton className="mb-2 h-4 w-32" />
          <Card><CardContent className="p-0"><ListSkeleton count={2} /></CardContent></Card>
        </div>
      </div>
    </div>
  );
}

export function AccountsSkeleton() {
  return (
    <div className="space-y-6">
      <CardGridSkeleton count={3} />
    </div>
  );
}

export function BudgetsSkeleton() {
  return <ProgressCardGridSkeleton count={4} />;
}

export function GoalsSkeleton() {
  return <ProgressCardGridSkeleton count={3} />;
}

export function LoansSkeleton() {
  return (
    <div className="space-y-4">
      {Array.from({ length: 2 }).map((_, i) => (
        <Card key={i}>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-lg" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-40" />
                </div>
              </div>
              <Skeleton className="h-5 w-14 rounded-full" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function ReportsSkeleton() {
  return (
    <div className="space-y-6">
      <StatTileGridSkeleton count={4} />
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartPanelSkeleton />
        <ChartPanelSkeleton />
      </div>
      <PanelSkeleton lines={4} />
      <PanelSkeleton lines={3} />
    </div>
  );
}

export function SettingsSkeleton() {
  return (
    <div className="space-y-6">
      <PanelSkeleton lines={2} />
      <PanelSkeleton lines={2} />
      <PanelSkeleton lines={3} />
      <PanelSkeleton lines={3} />
      <PanelSkeleton lines={1} />
    </div>
  );
}

export function AuthSkeleton() {
  return <div className="mo-auth" aria-busy="true"><div className="mo-wrap"><Skeleton className="h-80 w-full" /></div></div>;
}
