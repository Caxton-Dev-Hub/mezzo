'use client';

import { Suspense, useState } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  BatteryCharging,
  CreditCard,
  Package,
  Receipt,
  TrendingUp,
  Users,
  Wallet,
  Banknote,
} from 'lucide-react';
import { AuthGuard } from '@/components/auth-guard';
import type { RevenueDatum } from '@/components/admin/revenue-charts';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { PageSkeleton, Skeleton, SkeletonRows } from '@/components/ui/skeleton';
import { StatCard } from '@/components/ui/stat-card';
import { Tabs } from '@/components/ui/tabs';
import { queryKeys } from '@/hooks/queries';
import {
  getDailyRevenue,
  getDashboardStatistics,
  getMonthlyRevenue,
  getRecentTransactions,
} from '@/lib/api-client';
import { formatKobo } from '@/lib/money';
import { errorMessage, formatDateTime, titleCase } from '@/lib/utils';

const chartSkeleton = () => <Skeleton className="h-[280px] w-full rounded-xl" />;

const RevenueChart = dynamic(() => import('@/components/admin/revenue-charts').then((mod) => mod.RevenueChart), {
  ssr: false,
  loading: chartSkeleton,
});

const PricingPanel = dynamic(() => import('@/components/admin/pricing-panel').then((mod) => mod.PricingPanel), {
  ssr: false,
  loading: () => <Skeleton className="h-80 w-full rounded-2xl" />,
});

const DeviceChargingPricesPanel = dynamic(
  () => import('@/components/admin/device-charging-prices-panel').then((mod) => mod.DeviceChargingPricesPanel),
  { ssr: false, loading: () => <Skeleton className="h-80 w-full rounded-2xl" /> },
);

const CreditUserModal = dynamic(
  () => import('@/components/admin/credit-user-modal').then((mod) => mod.CreditUserModal),
  { ssr: false },
);

function monthLabel(month: string): string {
  const [year, index] = month.split('-').map(Number);
  return new Date(year, index - 1).toLocaleDateString('en-NG', { month: 'short', year: '2-digit' });
}

function dayLabel(date: string): string {
  return new Date(date).toLocaleDateString('en-NG', { month: 'short', day: 'numeric' });
}

function ChartCard({
  title,
  description,
  data,
  loading,
  error,
  variant,
}: {
  title: string;
  description: string;
  data: RevenueDatum[];
  loading: boolean;
  error: unknown;
  variant: 'area' | 'bar';
}) {
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <CardBody>
        {loading ? (
          chartSkeleton()
        ) : error ? (
          <Alert tone="danger">{errorMessage(error, 'Could not load revenue.')}</Alert>
        ) : data.some((point) => point.revenue > 0) ? (
          <RevenueChart data={data} variant={variant} />
        ) : (
          <EmptyState
            className="h-[280px] justify-center"
            icon={<TrendingUp className="h-6 w-6" />}
            title="No revenue yet"
            description="Revenue will chart here once rentals are paid."
          />
        )}
      </CardBody>
    </Card>
  );
}

function Overview() {
  const stats = useQuery({ queryKey: [...queryKeys.dashboard, 'statistics'], queryFn: getDashboardStatistics });
  const monthly = useQuery({ queryKey: [...queryKeys.dashboard, 'monthly'], queryFn: () => getMonthlyRevenue(12) });
  const daily = useQuery({ queryKey: [...queryKeys.dashboard, 'daily'], queryFn: getDailyRevenue });
  const transactions = useQuery({
    queryKey: [...queryKeys.dashboard, 'transactions'],
    queryFn: () => getRecentTransactions(50),
  });

  const s = stats.data;
  const cards = [
    { label: 'Revenue, all time', value: formatKobo(s?.totalRevenueAllTime ?? 0), icon: <Banknote className="h-4 w-4" /> },
    { label: 'Revenue this month', value: formatKobo(s?.monthlyRevenue ?? 0), icon: <TrendingUp className="h-4 w-4" /> },
    { label: 'Revenue today', value: formatKobo(s?.dailyRevenue ?? 0), icon: <Activity className="h-4 w-4" /> },
    { label: 'Active rentals', value: s?.activeRentalsCount ?? 0, icon: <BatteryCharging className="h-4 w-4" /> },
    { label: 'Users', value: s?.totalUsersCount ?? 0, icon: <Users className="h-4 w-4" /> },
    { label: 'Transactions', value: s?.totalTransactionsCount ?? 0, icon: <CreditCard className="h-4 w-4" /> },
    { label: 'Average transaction', value: formatKobo(s?.averageTransactionValue ?? 0), icon: <Receipt className="h-4 w-4" /> },
    { label: 'Powerbanks', value: s?.totalPowerbanksCount ?? 0, icon: <Package className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-8">
      {stats.isError ? (
        <Alert
          tone="danger"
          title="Could not load statistics"
          action={
            <Button size="sm" variant="secondary" onClick={() => void stats.refetch()}>
              Retry
            </Button>
          }
        >
          {errorMessage(stats.error, 'Try again in a moment.')}
        </Alert>
      ) : (
        <div className="stagger grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((card) => (
            <StatCard key={card.label} label={card.label} value={card.value} icon={card.icon} loading={stats.isLoading} />
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard
          title="Monthly revenue"
          description="Last 12 months"
          variant="area"
          loading={monthly.isLoading}
          error={monthly.error}
          data={(monthly.data ?? []).map((point) => ({
            label: monthLabel(point.month),
            revenue: point.revenueAmount,
            transactions: point.transactionCount,
          }))}
        />
        <ChartCard
          title="Daily revenue"
          description="This month"
          variant="bar"
          loading={daily.isLoading}
          error={daily.error}
          data={(daily.data ?? []).map((point) => ({
            label: dayLabel(point.date),
            revenue: point.revenueAmount,
            transactions: point.transactionCount,
          }))}
        />
      </div>

      <Card className="overflow-hidden">
        <CardHeader title="Recent transactions" description="The latest 50 ledger movements" />
        {transactions.isLoading ? (
          <CardBody>
            <SkeletonRows rows={6} />
          </CardBody>
        ) : transactions.isError ? (
          <CardBody>
            <Alert tone="danger">{errorMessage(transactions.error, 'Could not load transactions.')}</Alert>
          </CardBody>
        ) : transactions.data && transactions.data.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-y border-line-soft bg-surface-2 text-left text-xs uppercase tracking-wider text-mute">
                <tr>
                  <th className="px-5 py-3 font-medium">User</th>
                  <th className="px-5 py-3 font-medium">Type</th>
                  <th className="hidden px-5 py-3 font-medium md:table-cell">Description</th>
                  <th className="px-5 py-3 text-right font-medium">Amount</th>
                  <th className="hidden px-5 py-3 font-medium sm:table-cell">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {transactions.data.map((transaction) => (
                  <tr key={transaction.id} className="transition-colors hover:bg-surface-2/60">
                    <td className="max-w-[14rem] truncate px-5 py-3 font-medium">{transaction.userEmail}</td>
                    <td className="px-5 py-3">
                      <Badge tone="neutral">{titleCase(transaction.type)}</Badge>
                    </td>
                    <td className="hidden max-w-xs truncate px-5 py-3 text-fog md:table-cell">{transaction.description}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-medium tabular">
                      {formatKobo(transaction.amount, transaction.currency)}
                    </td>
                    <td className="hidden whitespace-nowrap px-5 py-3 text-fog sm:table-cell">
                      {formatDateTime(transaction.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={<Receipt className="h-6 w-6" />} title="No transactions yet" />
        )}
      </Card>
    </div>
  );
}

function FinanceContent() {
  const params = useSearchParams();
  const tab = params.get('tab') === 'pricing' ? 'pricing' : 'overview';
  const [crediting, setCrediting] = useState(false);

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Finance"
        description="Revenue, ledger activity, rental pricing and charging prices."
        actions={
          <Button onClick={() => setCrediting(true)}>
            <Wallet className="h-4 w-4" />
            Credit a user
          </Button>
        }
      />
      <Tabs
        className="mb-6"
        value={tab}
        items={[
          { value: 'overview', label: 'Overview', href: '/admin/dashboard' },
          { value: 'pricing', label: 'Pricing', href: '/admin/dashboard?tab=pricing' },
        ]}
      />
      {tab === 'pricing' ? (
        <div className="space-y-6">
          <PricingPanel />
          <DeviceChargingPricesPanel />
        </div>
      ) : (
        <Overview />
      )}
      {crediting ? <CreditUserModal open onClose={() => setCrediting(false)} /> : null}
    </>
  );
}

export default function AdminFinancePage() {
  return (
    <AuthGuard require="admin">
      <Suspense fallback={<PageSkeleton />}>
        <FinanceContent />
      </Suspense>
    </AuthGuard>
  );
}
