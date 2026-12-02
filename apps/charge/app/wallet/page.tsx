'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AuthGuard } from '@/components/auth-guard';
import { Navbar } from '@/components/layout/navbar';
import { AddFundsModal } from '@/components/add-funds-modal';
import { getWalletBalance, getWalletActivity } from '@/lib/api-client';
import type { WalletActivityResponse } from '@/lib/api-client';
import { Plus, ArrowUpRight, ArrowDownLeft } from 'lucide-react';

function WalletContent() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  const { data: walletData, isLoading } = useQuery({
    queryKey: ['wallet-balance'],
    queryFn: getWalletBalance,
  });

  const { data: activityData, isLoading: isLoadingActivity } = useQuery({
    queryKey: ['wallet-activity'],
    queryFn: getWalletActivity,
  });

  const balance = walletData?.available 
    ? parseFloat(walletData.available.amount) / 100 
    : 0;

  const getActivityLabel = (kind: WalletActivityResponse['kind']): string => {
    const labels: Record<WalletActivityResponse['kind'], string> = {
      WALLET_TOPUP: 'Wallet Top-up',
      ESCROW_FUNDING: 'Rental Payment',
      ESCROW_RELEASE: 'Refund',
      ESCROW_REFUND: 'Refund',
      DISPUTE_RESOLUTION: 'Dispute Resolution',
      PAYOUT: 'Payout',
      PAYOUT_REVERSAL: 'Payout Reversal',
      OTHER: 'Transaction',
    };
    return labels[kind];
  };

  const getActivityIcon = (direction: 'IN' | 'OUT') => {
    if (direction === 'IN') {
      return <ArrowDownLeft className="w-4 h-4 text-green-500" />;
    }
    return <ArrowUpRight className="w-4 h-4 text-amber-500" />;
  };

  return (
    <div className="min-h-screen bg-ink">
      <Navbar />
      <main className="max-w-5xl mx-auto px-6 py-12">
        <div className="mb-8">
          <h1 className="text-4xl font-display mb-2">Wallet</h1>
          <p className="text-fog">Manage your wallet balance and transactions</p>
        </div>

        <div className="grid lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-gradient-to-br from-mint to-mint-deep rounded-2xl p-8 text-white shadow-float">
              <p className="text-sm opacity-90 mb-2">Available Balance</p>
              <p className="text-5xl font-display mb-6 tabular">
                {isLoading ? '...' : `₦${balance.toLocaleString()}`}
              </p>
              <button 
                onClick={() => setIsModalOpen(true)}
                className="px-6 py-3 bg-white text-mint font-medium rounded-lg hover:bg-ink transition-colors flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Add Funds
              </button>
            </div>

            <div className="bg-surface rounded-2xl p-8 shadow-card">
              <h2 className="text-2xl font-display mb-6">Transaction History</h2>
              
              {isLoadingActivity ? (
                <div className="text-center py-12">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-mint mx-auto"></div>
                  <p className="mt-4 text-fog">Loading transactions...</p>
                </div>
              ) : !activityData || activityData.length === 0 ? (
                <div className="text-center py-12 text-fog">
                  <p>No transactions yet</p>
                  <p className="text-sm text-mute mt-2">
                    Your rental charges and wallet top-ups will appear here
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {activityData.map((activity) => {
                    const amount = parseFloat(activity.amount.amount) / 100;
                    const isCredit = activity.direction === 'IN';
                    
                    return (
                      <div 
                        key={activity.id} 
                        className="flex items-center justify-between p-4 bg-ink rounded-lg border border-line hover:border-mint/30 transition-colors"
                      >
                        <div className="flex items-center gap-4">
                          <div className="p-2 bg-surface rounded-lg">
                            {getActivityIcon(activity.direction)}
                          </div>
                          <div>
                            <p className="font-medium">{getActivityLabel(activity.kind)}</p>
                            <p className="text-sm text-fog">
                              {new Date(activity.occurredAt).toLocaleString('en-NG', {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              })}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className={`text-lg font-medium tabular ${isCredit ? 'text-green-500' : 'text-amber-500'}`}>
                            {isCredit ? '+' : '-'}₦{amount.toLocaleString('en-NG', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className="bg-surface-2 rounded-xl p-6 shadow-card">
              <h3 className="font-medium mb-4">How It Works</h3>
              <ol className="space-y-3 text-sm text-fog">
                <li className="flex gap-3">
                  <span className="font-medium text-vellum">1.</span>
                  <span>Add funds to your wallet</span>
                </li>
                <li className="flex gap-3">
                  <span className="font-medium text-vellum">2.</span>
                  <span>Rental charges are deducted automatically</span>
                </li>
                <li className="flex gap-3">
                  <span className="font-medium text-vellum">3.</span>
                  <span>Overdue fees are billed from your wallet</span>
                </li>
                <li className="flex gap-3">
                  <span className="font-medium text-vellum">4.</span>
                  <span>Maintain balance to avoid rental blocks</span>
                </li>
              </ol>
            </div>

            <div className="bg-surface rounded-xl p-6 shadow-card">
              <h3 className="font-medium mb-2">Payment Methods</h3>
              <p className="text-sm text-fog">
                We accept all major payment methods through Flutterwave: cards, bank transfers, and
                mobile money.
              </p>
            </div>
          </div>
        </div>
      </main>
      
      <AddFundsModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </div>
  );
}

export default function WalletPage() {
  return (
    <AuthGuard>
      <WalletContent />
    </AuthGuard>
  );
}
