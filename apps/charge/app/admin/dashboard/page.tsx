'use client';

import { useQuery } from '@tanstack/react-query';
import { AuthGuard } from '@/components/auth-guard';
import { Navbar } from '@/components/layout/navbar';
import {
  getDashboardStatistics,
  getMonthlyRevenue,
  getDailyRevenue,
  getRecentTransactions,
} from '@/lib/api-client';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { TrendingUp, Users, Activity, DollarSign, CreditCard, Package } from 'lucide-react';

function formatCurrency(kobo: number): string {
  return `₦${(kobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatMonth(monthStr: string): string {
  const [year, month] = monthStr.split('-');
  const date = new Date(parseInt(year), parseInt(month) - 1);
  return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

function formatDay(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

interface StatCardProps {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  trend?: string;
}

function StatCard({ title, value, icon, trend }: StatCardProps) {
  return (
    <div className="bg-surface rounded-xl p-6 shadow-card border border-line">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-fog mb-1">{title}</p>
          <h3 className="text-2xl font-display">{value}</h3>
          {trend && <p className="text-xs text-mint mt-1">{trend}</p>}
        </div>
        <div className="p-3 bg-mint/10 rounded-lg text-mint">{icon}</div>
      </div>
    </div>
  );
}

function AdminDashboardContent() {
  const { data: stats, isLoading: statsLoading, error: statsError, refetch: refetchStats } = useQuery({
    queryKey: ['dashboard-statistics'],
    queryFn: getDashboardStatistics,
  });

  const { data: monthlyRevenue, isLoading: monthlyLoading, error: monthlyError } = useQuery({
    queryKey: ['monthly-revenue'],
    queryFn: () => getMonthlyRevenue(12),
  });

  const { data: dailyRevenue, isLoading: dailyLoading, error: dailyError } = useQuery({
    queryKey: ['daily-revenue'],
    queryFn: getDailyRevenue,
  });

  const { data: recentTransactions, isLoading: transactionsLoading, error: transactionsError, refetch: refetchTransactions } = useQuery({
    queryKey: ['recent-transactions'],
    queryFn: () => getRecentTransactions(50),
  });

  const isLoading = statsLoading || monthlyLoading || dailyLoading || transactionsLoading;
  const error = statsError || monthlyError || dailyError || transactionsError;

  if (error) {
    return (
      <div className="min-h-screen bg-ink">
        <Navbar />
        <main className="max-w-7xl mx-auto px-6 py-12">
          <div className="bg-surface rounded-xl p-12 text-center shadow-card">
            <p className="text-danger mb-4">{(error as Error).message || 'Failed to load dashboard'}</p>
            <button
              onClick={() => {
                refetchStats();
                refetchTransactions();
              }}
              className="px-6 py-3 bg-mint text-white rounded-lg hover:bg-mint-deep transition-colors font-medium"
            >
              Retry
            </button>
          </div>
        </main>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-ink">
        <Navbar />
        <main className="max-w-7xl mx-auto px-6 py-12">
          <div className="bg-surface rounded-xl p-12 text-center shadow-card">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-mint mb-4"></div>
            <p className="text-fog">Loading dashboard...</p>
          </div>
        </main>
      </div>
    );
  }

  const monthlyChartData = monthlyRevenue?.map((item) => ({
    month: formatMonth(item.month),
    revenue: item.revenueAmount / 100,
    transactions: item.transactionCount,
  })) || [];

  const dailyChartData = dailyRevenue?.map((item) => ({
    date: formatDay(item.date),
    revenue: item.revenueAmount / 100,
    transactions: item.transactionCount,
  })) || [];

  return (
    <div className="min-h-screen bg-ink">
      <Navbar />
      <main className="max-w-7xl mx-auto px-6 py-12">
        <div className="mb-8">
          <h1 className="text-4xl font-display mb-2">Dashboard</h1>
          <p className="text-fog">Financial statistics and revenue analytics</p>
        </div>

        {/* Statistics Cards - Row 1 */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
          <StatCard
            title="Total Revenue"
            value={formatCurrency(stats?.totalRevenueAllTime || 0)}
            icon={<DollarSign className="w-6 h-6" />}
          />
          <StatCard
            title="Monthly Revenue"
            value={formatCurrency(stats?.monthlyRevenue || 0)}
            icon={<TrendingUp className="w-6 h-6" />}
          />
          <StatCard
            title="Daily Revenue"
            value={formatCurrency(stats?.dailyRevenue || 0)}
            icon={<Activity className="w-6 h-6" />}
          />
          <StatCard
            title="Active Rentals"
            value={stats?.activeRentalsCount || 0}
            icon={<Package className="w-6 h-6" />}
          />
        </div>

        {/* Statistics Cards - Row 2 */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <StatCard
            title="Total Users"
            value={stats?.totalUsersCount || 0}
            icon={<Users className="w-6 h-6" />}
          />
          <StatCard
            title="Total Transactions"
            value={stats?.totalTransactionsCount || 0}
            icon={<CreditCard className="w-6 h-6" />}
          />
          <StatCard
            title="Avg Transaction"
            value={formatCurrency(stats?.averageTransactionValue || 0)}
            icon={<Activity className="w-6 h-6" />}
          />
          <StatCard
            title="Total Powerbanks"
            value={stats?.totalPowerbanksCount || 0}
            icon={<Package className="w-6 h-6" />}
          />
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          {/* Monthly Revenue Chart */}
          <div className="bg-surface rounded-xl p-6 shadow-card border border-line">
            <h2 className="text-xl font-display mb-4">Monthly Revenue (Last 12 Months)</h2>
            {monthlyChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={monthlyChartData}>
                  <defs>
                    <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#00D9A0" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#00D9A0" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2A2D3A" />
                  <XAxis
                    dataKey="month"
                    stroke="#8B92A7"
                    tick={{ fill: '#8B92A7', fontSize: 12 }}
                  />
                  <YAxis
                    stroke="#8B92A7"
                    tick={{ fill: '#8B92A7', fontSize: 12 }}
                    tickFormatter={(value) => `₦${value.toLocaleString()}`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1A1D29',
                      border: '1px solid #2A2D3A',
                      borderRadius: '8px',
                      color: '#FFFFFF',
                    }}
                    formatter={(value) => {
                      const numValue = typeof value === 'number' ? value : 0;
                      return [
                        `₦${numValue.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`,
                        'Revenue',
                      ];
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#00D9A0"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#colorRevenue)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[300px] flex items-center justify-center text-fog">
                No data available
              </div>
            )}
          </div>

          {/* Daily Revenue Chart */}
          <div className="bg-surface rounded-xl p-6 shadow-card border border-line">
            <h2 className="text-xl font-display mb-4">Daily Revenue (Current Month)</h2>
            {dailyChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={dailyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2A2D3A" />
                  <XAxis
                    dataKey="date"
                    stroke="#8B92A7"
                    tick={{ fill: '#8B92A7', fontSize: 12 }}
                  />
                  <YAxis
                    stroke="#8B92A7"
                    tick={{ fill: '#8B92A7', fontSize: 12 }}
                    tickFormatter={(value) => `₦${value.toLocaleString()}`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1A1D29',
                      border: '1px solid #2A2D3A',
                      borderRadius: '8px',
                      color: '#FFFFFF',
                    }}
                    formatter={(value) => {
                      const numValue = typeof value === 'number' ? value : 0;
                      return [
                        `₦${numValue.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`,
                        'Revenue',
                      ];
                    }}
                  />
                  <Bar dataKey="revenue" fill="#00D9A0" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[300px] flex items-center justify-center text-fog">
                No data available
              </div>
            )}
          </div>
        </div>

        {/* Recent Transactions */}
        <div className="bg-surface rounded-xl shadow-card border border-line overflow-hidden">
          <div className="p-6 border-b border-line">
            <h2 className="text-xl font-display">Recent Transactions</h2>
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full">
              <thead className="bg-ink">
                <tr>
                  <th className="text-left px-6 py-4 text-sm font-medium text-fog">User Email</th>
                  <th className="text-left px-6 py-4 text-sm font-medium text-fog">Type</th>
                  <th className="text-right px-6 py-4 text-sm font-medium text-fog">Amount</th>
                  <th className="text-left px-6 py-4 text-sm font-medium text-fog">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {recentTransactions && recentTransactions.length > 0 ? (
                  recentTransactions.map((transaction) => (
                    <tr key={transaction.id} className="hover:bg-ink/50 transition-colors">
                      <td className="px-6 py-4 font-medium">{transaction.userEmail}</td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-mint/20 text-mint">
                          {transaction.type}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right font-mono">
                        {formatCurrency(transaction.amount)}
                      </td>
                      <td className="px-6 py-4 text-sm text-fog">
                        {new Date(transaction.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="px-6 py-12 text-center text-fog">
                      No transactions found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-4 p-4">
            {recentTransactions && recentTransactions.length > 0 ? (
              recentTransactions.map((transaction) => (
                <div key={transaction.id} className="bg-ink rounded-lg p-4 border border-line">
                  <div className="flex justify-between items-start mb-2">
                    <span className="font-medium truncate">{transaction.userEmail}</span>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-mint/20 text-mint ml-2">
                      {transaction.type}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="font-mono text-lg">{formatCurrency(transaction.amount)}</span>
                    <span className="text-xs text-fog">
                      {new Date(transaction.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-12 text-center text-fog">No transactions found</div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <AuthGuard requireAdmin>
      <AdminDashboardContent />
    </AuthGuard>
  );
}
