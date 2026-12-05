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
  getChargePricing,
  updateChargePricing,
  type UserSearchResult,
  type CreditUserRequest,
  type UpdatePricingRequest,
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
import { TrendingUp, Users, Activity, DollarSign, CreditCard, Package, X, Loader2, CheckCircle, Clock, AlertCircle } from 'lucide-react';

function formatCurrency(kobo: number): string {
  return `₦${(kobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// Naira/kobo conversion helpers
function koboPriceToNaira(kobo: number): number {
  return kobo / 100;
}

function nairaPriceToKobo(naira: number): number {
  return Math.round(naira * 100);
}

function formatNaira(naira: number): string {
  return `₦${naira.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDuration(ms: number): string {
  const hours = ms / (1000 * 60 * 60);
  if (hours < 1) {
    const minutes = ms / (1000 * 60);
    return `${minutes} minute${minutes !== 1 ? 's' : ''}`;
  }
  return `${hours} hour${hours !== 1 ? 's' : ''}`;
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

function formatTransactionDate(dateValue: Date | string): string {
  if (!dateValue) return 'Invalid Date';
  
  try {
    const date = typeof dateValue === 'string' ? new Date(dateValue) : dateValue;
    
    // Check if date is valid
    if (isNaN(date.getTime())) {
      return 'Invalid Date';
    }
    
    return date.toLocaleString('en-NG', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch (error) {
    return 'Invalid Date';
  }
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

interface PricingTabProps {
  setToast: (toast: { message: string; type: 'success' | 'error' } | null) => void;
}

function PricingTab({ setToast }: PricingTabProps) {
  const queryClient = useQueryClient();
  const [isEditing, setIsEditing] = useState(false);
  
  // Form state (in naira for amounts, ms for duration)
  const [baseRate, setBaseRate] = useState('');
  const [hourlyOverage, setHourlyOverage] = useState('');
  const [maxOverage, setMaxOverage] = useState('');
  const [rentalDuration, setRentalDuration] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const { data: pricing, isLoading } = useQuery({
    queryKey: ['pricing'],
    queryFn: getChargePricing,
  });

  const updateMutation = useMutation({
    mutationFn: (data: UpdatePricingRequest) => updateChargePricing(data),
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ['pricing'] });
      setIsEditing(false);
      
      const effectiveDate = new Date(data.effective_from);
      const now = new Date();
      
      if (effectiveDate <= now) {
        setToast({ message: 'Pricing updated and is now active!', type: 'success' });
      } else {
        setToast({ 
          message: `Pricing saved. Will take effect on ${effectiveDate.toLocaleString('en-NG')}`, 
          type: 'success' 
        });
      }
      setTimeout(() => setToast(null), 5000);
    },
    onError: (err: Error) => {
      setToast({ message: err.message || 'Failed to update pricing', type: 'error' });
      setTimeout(() => setToast(null), 5000);
    },
  });

  const handleEdit = () => {
    if (pricing) {
      // Convert kobo to naira for display
      setBaseRate(koboPriceToNaira(pricing.base_rate_amount).toString());
      setHourlyOverage(koboPriceToNaira(pricing.hourly_overage_amount).toString());
      setMaxOverage(koboPriceToNaira(pricing.max_overage_amount).toString());
      setRentalDuration(pricing.rental_duration_ms.toString());
      
      // Set effective_from to NOW (makes pricing immediately active)
      const now = new Date();
      setEffectiveFrom(now.toISOString().slice(0, 16));
      
      setReason('');
    }
    setIsEditing(true);
    setErrors({});
  };

  const handleCancel = () => {
    setIsEditing(false);
    setErrors({});
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    const baseRateNum = Number(baseRate);
    if (!baseRate || isNaN(baseRateNum) || baseRateNum <= 0) {
      newErrors.baseRate = 'Base rate must be a positive number';
    }

    const hourlyOverageNum = Number(hourlyOverage);
    if (hourlyOverage === '' || isNaN(hourlyOverageNum) || hourlyOverageNum < 0) {
      newErrors.hourlyOverage = 'Hourly overage must be a non-negative number';
    }

    const maxOverageNum = Number(maxOverage);
    if (maxOverage === '' || isNaN(maxOverageNum) || maxOverageNum < 0) {
      newErrors.maxOverage = 'Max overage must be a non-negative number';
    }

    // Validate max overage >= hourly overage
    if (maxOverageNum < hourlyOverageNum) {
      newErrors.maxOverage = 'Maximum overage must be greater than or equal to hourly overage';
    }

    const rentalDurationNum = Number(rentalDuration);
    if (!rentalDuration || isNaN(rentalDurationNum) || rentalDurationNum <= 0) {
      newErrors.rentalDuration = 'Rental duration must be a positive number';
    }

    if (!effectiveFrom) {
      newErrors.effectiveFrom = 'Effective date is required';
    }

    if (!reason || reason.trim().length < 10) {
      newErrors.reason = 'Reason must be at least 10 characters';
    } else if (reason.trim().length > 500) {
      newErrors.reason = 'Reason cannot exceed 500 characters';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSave = () => {
    if (!validateForm()) return;

    // Convert naira to kobo before sending to API
    const data: UpdatePricingRequest = {
      base_rate_amount: nairaPriceToKobo(Number(baseRate)),
      hourly_overage_amount: nairaPriceToKobo(Number(hourlyOverage)),
      max_overage_amount: nairaPriceToKobo(Number(maxOverage)),
      rental_duration_ms: Number(rentalDuration),
      effective_from: new Date(effectiveFrom).toISOString(),
      reason: reason.trim(),
    };

    updateMutation.mutate(data);
  };

  if (isLoading) {
    return (
      <div className="text-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-mint mx-auto"></div>
        <p className="mt-4 text-fog">Loading pricing...</p>
      </div>
    );
  }

  return (
    <div>
      {/* Current Pricing Display */}
      {!isEditing && pricing && (
        <div className="bg-surface rounded-xl p-8 shadow-card border border-line">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-display">Current Pricing</h2>
            <button
              onClick={handleEdit}
              className="px-6 py-2 bg-mint text-shadow rounded-lg hover:bg-mint/90 transition-colors font-medium"
            >
              Edit Pricing
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Base Rate */}
            <div className="bg-ink rounded-lg p-6 border border-line">
              <div className="flex items-center gap-3 mb-2">
                <DollarSign className="w-5 h-5 text-mint" />
                <h3 className="text-sm font-medium text-fog">Base Rental Rate</h3>
              </div>
              <p className="text-3xl font-display">{formatCurrency(pricing.base_rate_amount)}</p>
              <p className="text-sm text-fog mt-1">per {formatDuration(pricing.rental_duration_ms)}</p>
            </div>

            {/* Rental Duration */}
            <div className="bg-ink rounded-lg p-6 border border-line">
              <div className="flex items-center gap-3 mb-2">
                <Clock className="w-5 h-5 text-mint" />
                <h3 className="text-sm font-medium text-fog">Rental Duration</h3>
              </div>
              <p className="text-3xl font-display">{formatDuration(pricing.rental_duration_ms)}</p>
              <p className="text-sm text-fog mt-1">{(pricing.rental_duration_ms / 1000).toLocaleString()} seconds</p>
            </div>

            {/* Hourly Overage */}
            <div className="bg-ink rounded-lg p-6 border border-line">
              <div className="flex items-center gap-3 mb-2">
                <DollarSign className="w-5 h-5 text-amber-500" />
                <h3 className="text-sm font-medium text-fog">Hourly Overage Rate</h3>
              </div>
              <p className="text-3xl font-display">{formatCurrency(pricing.hourly_overage_amount)}</p>
              <p className="text-sm text-fog mt-1">per hour after base duration</p>
            </div>

            {/* Max Overage */}
            <div className="bg-ink rounded-lg p-6 border border-line">
              <div className="flex items-center gap-3 mb-2">
                <AlertCircle className="w-5 h-5 text-red-500" />
                <h3 className="text-sm font-medium text-fog">Maximum Overage</h3>
              </div>
              <p className="text-3xl font-display">{formatCurrency(pricing.max_overage_amount)}</p>
              <p className="text-sm text-fog mt-1">maximum additional charge</p>
            </div>
          </div>

          {/* Metadata */}
          <div className="mt-8 pt-6 border-t border-line">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-fog">Effective From</p>
                <p className="font-medium mt-1">
                  {new Date(pricing.effective_from).toLocaleString('en-NG', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </p>
              </div>
              <div>
                <p className="text-fog">Last Updated</p>
                <p className="font-medium mt-1">
                  {new Date(pricing.created_at).toLocaleString('en-NG', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Form */}
      {isEditing && (
        <div className="bg-surface rounded-xl p-8 shadow-card border border-line">
          <h2 className="text-2xl font-display mb-6">Update Pricing</h2>

          <div className="space-y-6">
            {/* Info Box */}
            <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-blue-500 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-blue-400">
                <p className="font-medium mb-1">Important Notes:</p>
                <ul className="list-disc list-inside space-y-1 text-blue-300/80">
                  <li>Amounts are entered in naira (₦) and converted to kobo for storage</li>
                  <li>Duration is in milliseconds (3600000 ms = 1 hour)</li>
                  <li>New pricing takes effect at the specified date/time</li>
                  <li>Existing rentals continue at their original rate</li>
                </ul>
              </div>
            </div>

            {/* Base Rate */}
            <div>
              <label htmlFor="baseRate" className="block text-sm font-medium mb-2">
                Base Rental Rate (₦)
              </label>
              <input
                id="baseRate"
                type="number"
                value={baseRate}
                onChange={(e) => setBaseRate(e.target.value)}
                className="w-full px-4 py-3 bg-ink border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-mint focus:border-transparent"
                placeholder="600"
                step="0.01"
              />
              {errors.baseRate && (
                <p className="mt-1 text-sm text-red-500">{errors.baseRate}</p>
              )}
              {baseRate && !isNaN(Number(baseRate)) && (
                <p className="mt-1 text-sm text-fog">
                  {formatNaira(Number(baseRate))} → {nairaPriceToKobo(Number(baseRate)).toLocaleString()} kobo
                </p>
              )}
            </div>

            {/* Hourly Overage */}
            <div>
              <label htmlFor="hourlyOverage" className="block text-sm font-medium mb-2">
                Hourly Overage Rate (₦)
              </label>
              <input
                id="hourlyOverage"
                type="number"
                value={hourlyOverage}
                onChange={(e) => setHourlyOverage(e.target.value)}
                className="w-full px-4 py-3 bg-ink border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-mint focus:border-transparent"
                placeholder="25"
                step="0.01"
              />
              {errors.hourlyOverage && (
                <p className="mt-1 text-sm text-red-500">{errors.hourlyOverage}</p>
              )}
              {hourlyOverage && !isNaN(Number(hourlyOverage)) && (
                <p className="mt-1 text-sm text-fog">
                  {formatNaira(Number(hourlyOverage))} → {nairaPriceToKobo(Number(hourlyOverage)).toLocaleString()} kobo per hour
                </p>
              )}
            </div>

            {/* Max Overage */}
            <div>
              <label htmlFor="maxOverage" className="block text-sm font-medium mb-2">
                Maximum Overage (₦)
              </label>
              <input
                id="maxOverage"
                type="number"
                value={maxOverage}
                onChange={(e) => setMaxOverage(e.target.value)}
                className="w-full px-4 py-3 bg-ink border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-mint focus:border-transparent"
                placeholder="600"
                step="0.01"
              />
              {errors.maxOverage && (
                <p className="mt-1 text-sm text-red-500">{errors.maxOverage}</p>
              )}
              {maxOverage && !isNaN(Number(maxOverage)) && (
                <p className="mt-1 text-sm text-fog">
                  {formatNaira(Number(maxOverage))} → {nairaPriceToKobo(Number(maxOverage)).toLocaleString()} kobo maximum
                </p>
              )}
            </div>

            {/* Rental Duration */}
            <div>
              <label htmlFor="rentalDuration" className="block text-sm font-medium mb-2">
                Rental Duration (ms)
              </label>
              <input
                id="rentalDuration"
                type="number"
                value={rentalDuration}
                onChange={(e) => setRentalDuration(e.target.value)}
                className="w-full px-4 py-3 bg-ink border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-mint focus:border-transparent"
                placeholder="86400000"
              />
              {errors.rentalDuration && (
                <p className="mt-1 text-sm text-red-500">{errors.rentalDuration}</p>
              )}
              {rentalDuration && !isNaN(Number(rentalDuration)) && (
                <p className="mt-1 text-sm text-fog">
                  = {formatDuration(Number(rentalDuration))}
                </p>
              )}
              <div className="mt-2 text-xs text-fog">
                Common durations: 1 hour = 3,600,000 ms | 12 hours = 43,200,000 ms | 24 hours = 86,400,000 ms
              </div>
            </div>

            {/* Effective From */}
            <div>
              <label htmlFor="effectiveFrom" className="block text-sm font-medium mb-2">
                Effective From
              </label>
              <input
                id="effectiveFrom"
                type="datetime-local"
                value={effectiveFrom}
                onChange={(e) => setEffectiveFrom(e.target.value)}
                className="w-full px-4 py-3 bg-ink border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-mint focus:border-transparent"
              />
              {errors.effectiveFrom && (
                <p className="mt-1 text-sm text-red-500">{errors.effectiveFrom}</p>
              )}
              <p className="mt-1 text-xs text-fog">
                Set to current time for immediate activation, or future date for scheduled pricing
              </p>
            </div>

            {/* Reason */}
            <div>
              <label htmlFor="reason" className="block text-sm font-medium mb-2">
                Reason for Price Change
              </label>
              <textarea
                id="reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                className="w-full px-4 py-3 bg-ink border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-mint focus:border-transparent resize-none"
                placeholder="Explain why pricing is being updated..."
              />
              {errors.reason && (
                <p className="mt-1 text-sm text-red-500">{errors.reason}</p>
              )}
              <p className="mt-1 text-xs text-fog">
                {reason.length}/500 characters (minimum 10)
              </p>
            </div>

            {/* Error Message */}
            {updateMutation.isError && (
              <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 flex items-center gap-3">
                <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
                <p className="text-red-500">
                  {updateMutation.error instanceof Error
                    ? updateMutation.error.message
                    : 'Failed to update pricing'}
                </p>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex gap-4 pt-4">
              <button
                onClick={handleSave}
                disabled={updateMutation.isPending}
                className="flex-1 px-6 py-3 bg-mint text-shadow rounded-lg hover:bg-mint/90 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
              </button>
              <button
                onClick={handleCancel}
                disabled={updateMutation.isPending}
                className="flex-1 px-6 py-3 bg-ink text-vellum border border-line rounded-lg hover:bg-ink/80 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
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
  const [activeTab, setActiveTab] = useState<'dashboard' | 'pricing'>('dashboard');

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
            <p className="text-danger mb-4">{error?.message || 'Failed to load dashboard'}</p>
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
            <h1 className="text-4xl font-display mb-2">Financial Dashboard</h1>
            <p className="text-fog">Financial statistics, revenue analytics, and pricing management</p>
          </div>
          {activeTab === 'dashboard' && (
            <button
              onClick={() => setCreditModalOpen(true)}
              className="px-6 py-3 bg-mint text-white rounded-lg hover:bg-mint-deep transition-colors font-medium"
            >
              Credit User Account
            </button>
          )}
        </div>

        {/* Tab Navigation */}
        <div className="mb-8 border-b border-line">
          <div className="flex gap-8">
            <button
              onClick={() => setActiveTab('dashboard')}
              className={`pb-4 px-2 font-medium transition-colors relative ${
                activeTab === 'dashboard'
                  ? 'text-mint'
                  : 'text-fog hover:text-vellum'
              }`}
            >
              Dashboard
              {activeTab === 'dashboard' && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-mint"></div>
              )}
            </button>
            <button
              onClick={() => setActiveTab('pricing')}
              className={`pb-4 px-2 font-medium transition-colors relative ${
                activeTab === 'pricing'
                  ? 'text-mint'
                  : 'text-fog hover:text-vellum'
              }`}
            >
              Pricing
              {activeTab === 'pricing' && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-mint"></div>
              )}
            </button>
          </div>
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

        {/* Dashboard Tab Content */}
        {activeTab === 'dashboard' && (
          <>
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
                        formatter={(value: number | string | readonly (string | number)[] | undefined) => {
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
                        formatter={(value: number | string | readonly (string | number)[] | undefined) => {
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
                            {formatTransactionDate(transaction.createdAt)}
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
                          {formatTransactionDate(transaction.createdAt)}
                        </span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-12 text-center text-fog">No transactions found</div>
                )}
              </div>
            </div>
          </>
        )}

        {/* Pricing Tab Content */}
        {activeTab === 'pricing' && <PricingTab setToast={setToast} />}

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
