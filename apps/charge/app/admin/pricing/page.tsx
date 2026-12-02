'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getChargePricing, updateChargePricing } from '@/lib/api-client';
import type { UpdatePricingRequest } from '@/lib/api-client';
import { DollarSign, Clock, AlertCircle, CheckCircle } from 'lucide-react';

function formatCurrency(kobo: number): string {
  return `₦${(kobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDuration(ms: number): string {
  const hours = ms / (1000 * 60 * 60);
  if (hours < 1) {
    const minutes = ms / (1000 * 60);
    return `${minutes} minute${minutes !== 1 ? 's' : ''}`;
  }
  return `${hours} hour${hours !== 1 ? 's' : ''}`;
}

export default function PricingPage() {
  const queryClient = useQueryClient();
  const [isEditing, setIsEditing] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  // Form state (in kobo for amounts, ms for duration)
  const [baseRate, setBaseRate] = useState('');
  const [hourlyOverage, setHourlyOverage] = useState('');
  const [maxOverage, setMaxOverage] = useState('');
  const [rentalDuration, setRentalDuration] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const { data: pricing, isLoading } = useQuery({
    queryKey: ['pricing'],
    queryFn: getChargePricing,
  });

  const updateMutation = useMutation({
    mutationFn: (data: UpdatePricingRequest) => updateChargePricing(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pricing'] });
      setIsEditing(false);
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 5000);
    },
  });

  const handleEdit = () => {
    if (pricing) {
      setBaseRate(pricing.base_rate_amount.toString());
      setHourlyOverage(pricing.hourly_overage_amount.toString());
      setMaxOverage(pricing.max_overage_amount.toString());
      setRentalDuration(pricing.rental_duration_ms.toString());
      
      // Set effective_from to current time by default
      const now = new Date();
      setEffectiveFrom(now.toISOString().slice(0, 16));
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
    if (!hourlyOverage || isNaN(hourlyOverageNum) || hourlyOverageNum < 0) {
      newErrors.hourlyOverage = 'Hourly overage must be a non-negative number';
    }

    const maxOverageNum = Number(maxOverage);
    if (!maxOverage || isNaN(maxOverageNum) || maxOverageNum < 0) {
      newErrors.maxOverage = 'Max overage must be a non-negative number';
    }

    const rentalDurationNum = Number(rentalDuration);
    if (!rentalDuration || isNaN(rentalDurationNum) || rentalDurationNum <= 0) {
      newErrors.rentalDuration = 'Rental duration must be a positive number';
    }

    if (!effectiveFrom) {
      newErrors.effectiveFrom = 'Effective date is required';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSave = () => {
    if (!validateForm()) return;

    const data: UpdatePricingRequest = {
      base_rate_amount: Number(baseRate),
      hourly_overage_amount: Number(hourlyOverage),
      max_overage_amount: Number(maxOverage),
      rental_duration_ms: Number(rentalDuration),
      effective_from: new Date(effectiveFrom).toISOString(),
    };

    updateMutation.mutate(data);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-shadow text-vellum p-8">
        <div className="max-w-4xl mx-auto">
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-mint mx-auto"></div>
            <p className="mt-4 text-fog">Loading pricing...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-shadow text-vellum p-8">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-display mb-2">Pricing Management</h1>
          <p className="text-fog">Configure rental pricing for powerbanks</p>
        </div>

        {/* Success Message */}
        {showSuccess && (
          <div className="mb-6 bg-green-500/10 border border-green-500/30 rounded-lg p-4 flex items-center gap-3">
            <CheckCircle className="w-5 h-5 text-green-500 flex-shrink-0" />
            <p className="text-green-500">Pricing updated successfully!</p>
          </div>
        )}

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
                    <li>Amounts are in kobo (100 kobo = ₦1)</li>
                    <li>Duration is in milliseconds (3600000 ms = 1 hour)</li>
                    <li>New pricing takes effect at the specified date/time</li>
                    <li>Existing rentals continue at their original rate</li>
                  </ul>
                </div>
              </div>

              {/* Base Rate */}
              <div>
                <label htmlFor="baseRate" className="block text-sm font-medium mb-2">
                  Base Rental Rate (kobo)
                </label>
                <input
                  id="baseRate"
                  type="number"
                  value={baseRate}
                  onChange={(e) => setBaseRate(e.target.value)}
                  className="w-full px-4 py-3 bg-ink border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-mint focus:border-transparent"
                  placeholder="60000"
                />
                {errors.baseRate && (
                  <p className="mt-1 text-sm text-red-500">{errors.baseRate}</p>
                )}
                {baseRate && !isNaN(Number(baseRate)) && (
                  <p className="mt-1 text-sm text-fog">
                    = {formatCurrency(Number(baseRate))}
                  </p>
                )}
              </div>

              {/* Rental Duration */}
              <div>
                <label htmlFor="rentalDuration" className="block text-sm font-medium mb-2">
                  Rental Duration (milliseconds)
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
              </div>

              {/* Hourly Overage */}
              <div>
                <label htmlFor="hourlyOverage" className="block text-sm font-medium mb-2">
                  Hourly Overage Rate (kobo)
                </label>
                <input
                  id="hourlyOverage"
                  type="number"
                  value={hourlyOverage}
                  onChange={(e) => setHourlyOverage(e.target.value)}
                  className="w-full px-4 py-3 bg-ink border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-mint focus:border-transparent"
                  placeholder="2500"
                />
                {errors.hourlyOverage && (
                  <p className="mt-1 text-sm text-red-500">{errors.hourlyOverage}</p>
                )}
                {hourlyOverage && !isNaN(Number(hourlyOverage)) && (
                  <p className="mt-1 text-sm text-fog">
                    = {formatCurrency(Number(hourlyOverage))} per hour
                  </p>
                )}
              </div>

              {/* Max Overage */}
              <div>
                <label htmlFor="maxOverage" className="block text-sm font-medium mb-2">
                  Maximum Overage (kobo)
                </label>
                <input
                  id="maxOverage"
                  type="number"
                  value={maxOverage}
                  onChange={(e) => setMaxOverage(e.target.value)}
                  className="w-full px-4 py-3 bg-ink border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-mint focus:border-transparent"
                  placeholder="60000"
                />
                {errors.maxOverage && (
                  <p className="mt-1 text-sm text-red-500">{errors.maxOverage}</p>
                )}
                {maxOverage && !isNaN(Number(maxOverage)) && (
                  <p className="mt-1 text-sm text-fog">
                    = {formatCurrency(Number(maxOverage))} maximum
                  </p>
                )}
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

        {/* Quick Reference */}
        <div className="mt-8 bg-surface rounded-xl p-6 shadow-card border border-line">
          <h3 className="text-lg font-display mb-4">Quick Reference</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-fog mb-2">Common Durations:</p>
              <ul className="space-y-1 text-fog">
                <li>• 1 hour = 3,600,000 ms</li>
                <li>• 12 hours = 43,200,000 ms</li>
                <li>• 24 hours = 86,400,000 ms</li>
                <li>• 48 hours = 172,800,000 ms</li>
              </ul>
            </div>
            <div>
              <p className="text-fog mb-2">Common Amounts:</p>
              <ul className="space-y-1 text-fog">
                <li>• ₦1 = 100 kobo</li>
                <li>• ₦10 = 1,000 kobo</li>
                <li>• ₦100 = 10,000 kobo</li>
                <li>• ₦600 = 60,000 kobo</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
