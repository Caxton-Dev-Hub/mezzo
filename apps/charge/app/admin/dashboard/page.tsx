'use client';

import { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AuthGuard } from '@/components/auth-guard';
import { Navbar } from '@/components/layout/navbar';
import {
  getDashboardStatistics,
  getMonthlyRevenue,
  getDailyRevenue,
  getRecentTransactions,
  creditUserAccount,
  searchUsers,
  type UserSearchResult,
  type CreditUserRequest,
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
import { TrendingUp, Users, Activity, DollarSign, CreditCard, Package, X, Loader2, CheckCircle } from 'lucide-react';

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

interface CreditUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (userId: string, amountInKobo: number, reason: string) => void;
  isPending: boolean;
}

function CreditUserModal({ isOpen, onClose, onSubmit, isPending }: CreditUserModalProps) {
  const [userId, setUserId] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [error, setError] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Debounce user search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(userSearchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [userSearchQuery]);

  // Fetch users based on debounced query
  const { data: users = [], isLoading: isSearching } = useQuery({
    queryKey: ['users-search', debouncedQuery],
    queryFn: () => searchUsers(debouncedQuery, 'USER'),
    enabled: debouncedQuery.length >= 2,
  });

  // Handle click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectUser = (user: UserSearchResult) => {
    setUserId(user.id);
    setUserSearchQuery(user.email);
    setIsDropdownOpen(false);
    setHighlightedIndex(-1);
    setError('');
  };

  const handleUserSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setUserSearchQuery(value);
    setUserId('');
    setIsDropdownOpen(true);
    setHighlightedIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isDropdownOpen) {
      if (e.key === 'ArrowDown' && users.length > 0) {
        setIsDropdownOpen(true);
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlightedIndex((prev) => (prev < users.length - 1 ? prev + 1 : prev));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : -1));
        break;
      case 'Enter':
        e.preventDefault();
        if (highlightedIndex >= 0 && users[highlightedIndex]) {
          handleSelectUser(users[highlightedIndex]);
        }
        break;
      case 'Escape':
        e.preventDefault();
        setIsDropdownOpen(false);
        setHighlightedIndex(-1);
        break;
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!userId) {
      setError('Please select a user from the search results');
      return;
    }

    const amountNum = parseFloat(amount);
    if (!amount || isNaN(amountNum) || amountNum < 1) {
      setError('Amount must be at least ₦1');
      return;
    }

    if (amountNum > 100000) {
      setError('Amount cannot exceed ₦100,000');
      return;
    }

    if (!reason.trim() || reason.trim().length < 10) {
      setError('Reason must be at least 10 characters');
      return;
    }

    if (reason.trim().length > 500) {
      setError('Reason cannot exceed 500 characters');
      return;
    }

    const amountInKobo = Math.round(amountNum * 100);
    onSubmit(userId, amountInKobo, reason.trim());
  };

  const resetForm = () => {
    setUserId('');
    setAmount('');
    setReason('');
    setUserSearchQuery('');
    setError('');
    setIsDropdownOpen(false);
    setHighlightedIndex(-1);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const showDropdown = isDropdownOpen && debouncedQuery.length >= 2 && (isSearching || users.length > 0);
  const showEmpty = isDropdownOpen && debouncedQuery.length >= 2 && !isSearching && users.length === 0;

  const highlightMatch = (email: string, query: string) => {
    const index = email.toLowerCase().indexOf(query.toLowerCase());
    if (index === -1) return email;

    return (
      <>
        {email.slice(0, index)}
        <span className="font-semibold text-mint">{email.slice(index, index + query.length)}</span>
        {email.slice(index + query.length)}
      </>
    );
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="bg-surface rounded-2xl shadow-float max-w-md w-full mx-4 overflow-hidden">
        <div className="flex items-center justify-between p-6 border-b border-line">
          <h2 className="text-2xl font-display">Credit User Account</h2>
          <button
            onClick={handleClose}
            className="p-2 hover:bg-ink rounded-lg transition-colors"
            aria-label="Close"
            disabled={isPending}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6">
          {/* User Search */}
          <div className="mb-4" ref={wrapperRef}>
            <label htmlFor="user-search" className="block text-sm font-medium mb-2">
              Select User
            </label>
            <input
              id="user-search"
              type="text"
              value={userSearchQuery}
              onChange={handleUserSearchChange}
              onKeyDown={handleKeyDown}
              onFocus={() => {
                if (debouncedQuery.length >= 2) {
                  setIsDropdownOpen(true);
                }
              }}
              disabled={isPending}
              placeholder="Search by email..."
              className="w-full px-4 py-3 bg-ink border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-mint focus:border-transparent"
            />
            
            {/* Dropdown */}
            {(showDropdown || showEmpty) && (
              <div className="absolute z-10 w-full max-w-[calc(28rem-3rem)] mt-1 bg-surface border border-line rounded-lg shadow-card max-h-60 overflow-y-auto">
                {isSearching && (
                  <div className="px-4 py-3 flex items-center gap-2 text-sm text-fog">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Searching...
                  </div>
                )}

                {!isSearching && users.length > 0 && (
                  <ul>
                    {users.map((user, index) => (
                      <li key={user.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectUser(user)}
                          onMouseEnter={() => setHighlightedIndex(index)}
                          className={`w-full px-4 py-3 text-left flex items-center justify-between gap-2 transition-colors ${
                            highlightedIndex === index ? 'bg-ink' : 'hover:bg-ink'
                          }`}
                        >
                          <span className="text-sm">
                            {highlightMatch(user.email, debouncedQuery)}
                          </span>
                          {user.emailVerified && (
                            <CheckCircle className="h-4 w-4 text-mint flex-shrink-0" />
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {showEmpty && (
                  <div className="px-4 py-3 text-sm text-fog">
                    No users found
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Amount Input */}
          <div className="mb-4">
            <label htmlFor="amount" className="block text-sm font-medium mb-2">
              Amount (₦)
            </label>
            <input
              id="amount"
              type="number"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setError('');
              }}
              disabled={isPending}
              min="1"
              max="100000"
              step="1"
              placeholder="1000"
              className="w-full px-4 py-3 bg-ink border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-mint focus:border-transparent"
            />
            <p className="mt-1 text-xs text-fog">Maximum: ₦100,000</p>
          </div>

          {/* Reason Textarea */}
          <div className="mb-6">
            <label htmlFor="reason" className="block text-sm font-medium mb-2">
              Reason for Credit
            </label>
            <textarea
              id="reason"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setError('');
              }}
              disabled={isPending}
              rows={3}
              minLength={10}
              maxLength={500}
              placeholder="Explain why this credit is being issued..."
              className="w-full px-4 py-3 bg-ink border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-mint focus:border-transparent resize-none"
            />
            <p className="mt-1 text-xs text-fog">
              {reason.length}/500 characters (minimum 10)
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-danger/10 border border-danger/20 rounded-lg text-sm text-danger">
              {error}
            </div>
          )}

          <div className="flex gap-3">
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 px-6 py-3 border border-line rounded-lg hover:bg-ink transition-colors font-medium"
              disabled={isPending}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="flex-1 px-6 py-3 bg-mint text-white rounded-lg hover:bg-mint-deep transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPending ? 'Processing...' : 'Credit Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function AdminDashboardContent() {
  const queryClient = useQueryClient();
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [creditModalOpen, setCreditModalOpen] = useState(false);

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

  const creditUserMutation = useMutation({
    mutationFn: ({ userId, data }: { userId: string; data: CreditUserRequest }) =>
      creditUserAccount(userId, data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['wallet-balance'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-statistics'] });
      setCreditModalOpen(false);
      setToast({ message: 'User account credited successfully', type: 'success' });
      void setTimeout(() => setToast(null), 3000);
    },
    onError: (err: Error) => {
      setToast({ message: err.message || 'Failed to credit account', type: 'error' });
      void setTimeout(() => setToast(null), 3000);
    },
  });

  const handleCreditSubmit = (userId: string, amountInKobo: number, reason: string) => {
    creditUserMutation.mutate({
      userId,
      data: { amount: amountInKobo, reason },
    });
  };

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
                void refetchStats();
                void refetchTransactions();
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
        <div className="mb-8 flex items-start justify-between">
          <div>
            <h1 className="text-4xl font-display mb-2">Dashboard</h1>
            <p className="text-fog">Financial statistics and revenue analytics</p>
          </div>
          <button
            onClick={() => setCreditModalOpen(true)}
            className="px-6 py-3 bg-mint text-white rounded-lg hover:bg-mint-deep transition-colors font-medium"
          >
            Credit User Account
          </button>
        </div>

        {/* Toast Notifications */}
        {toast && (
          <div
            className={`fixed top-4 right-4 z-50 p-4 rounded-lg shadow-float ${
              toast.type === 'success' ? 'bg-mint text-white' : 'bg-danger text-white'
            }`}
          >
            {toast.message}
          </div>
        )}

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
                    tickFormatter={(value: number | string) => `₦${value.toLocaleString()}`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1A1D29',
                      border: '1px solid #2A2D3A',
                      borderRadius: '8px',
                      color: '#FFFFFF',
                    }}
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    formatter={(value: any) => {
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
                    tickFormatter={(value: number | string) => `₦${value.toLocaleString()}`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1A1D29',
                      border: '1px solid #2A2D3A',
                      borderRadius: '8px',
                      color: '#FFFFFF',
                    }}
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    formatter={(value: any) => {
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

        {/* Credit User Modal */}
        <CreditUserModal
          isOpen={creditModalOpen}
          onClose={() => setCreditModalOpen(false)}
          onSubmit={handleCreditSubmit}
          isPending={creditUserMutation.isPending}
        />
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
