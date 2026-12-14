'use client';

import { useQuery } from '@tanstack/react-query';
import { AuthGuard } from '@/components/auth-guard';
import { Navbar } from '@/components/layout/navbar';
import { getAvailablePowerbanks, getWalletBalance, getPublicPricing } from '@/lib/api-client';
import type { PowerbankDto } from '@/lib/api-client';
import { Battery, MapPin, Store, AlertCircle, Package, Wallet, QrCode, CheckSquare, Square } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { QRScanner } from '@/components/qr-scanner';
import { checkout } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { formatCurrency } from '@/lib/utils';

function BrowseContent() {
  const router = useRouter();
  const [showScanner, setShowScanner] = useState(false);
  const [selectedPowerbanks, setSelectedPowerbanks] = useState<string[]>([]); // Array of powerbank IDs
  const [bulkRenting, setBulkRenting] = useState(false);
  const { user } = useAuth();
  
  const { data: powerbanksData, isLoading } = useQuery({
    queryKey: ['available-powerbanks'],
    queryFn: () => getAvailablePowerbanks(),
  });

  const { data: walletData } = useQuery({
    queryKey: ['wallet-balance'],
    queryFn: getWalletBalance,
  });

  const { data: pricing, isLoading: pricingLoading } = useQuery({
    queryKey: ['public-pricing'],
    queryFn: getPublicPricing,
  });

  const balance = walletData?.available 
    ? parseFloat(walletData.available.amount) / 100 
    : 0;

  // Group powerbanks by shop
  const powerbanksByShop = powerbanksData?.items.reduce((acc, pb) => {
    if (!acc[pb.shopId]) {
      acc[pb.shopId] = {
        shopId: pb.shopId,
        powerbanks: [],
      };
    }
    acc[pb.shopId].powerbanks.push(pb);
    return acc;
  }, {} as Record<string, { shopId: string; powerbanks: PowerbankDto[] }>);

  const shops = powerbanksByShop ? Object.values(powerbanksByShop) : [];

  const handleQRScan = (result: string) => {
    // Extract powerbank number or ID from the scanned URL
    try {
      const url = new URL(result);
      const pb = url.searchParams.get('pb');
      const powerbankId = url.searchParams.get('powerbank');
      
      if (pb || powerbankId) {
        const param = pb ? `pb=${pb}` : `powerbank=${powerbankId}`;
        router.push(`/scan?${param}`);
      } else {
        alert('Invalid QR code - no powerbank identifier found');
      }
    } catch {
      // If not a URL, might be just the powerbank number
      if (result) {
        router.push(`/scan?pb=${result}`);
      }
    }
  };

  const togglePowerbankSelection = (powerbankId: string) => {
    setSelectedPowerbanks(prev => 
      prev.includes(powerbankId) 
        ? prev.filter(id => id !== powerbankId)
        : [...prev, powerbankId]
    );
  };

  const handleBulkRent = async () => {
    if (selectedPowerbanks.length === 0) {
      alert('Please select at least one powerbank');
      return;
    }

    if (!user?.email) {
      router.push('/login?redirectTo=/browse');
      return;
    }

    setBulkRenting(true);
    
    try {
      const allPowerbanks = powerbanksData?.items || [];
      const selectedPowerbankData = allPowerbanks.filter(pb => selectedPowerbanks.includes(pb.id));
      
      // Rent each powerbank sequentially
      for (const pb of selectedPowerbankData) {
        await checkout({
          powerbankId: pb.id,
          shopId: pb.shopId,
          customerEmail: user.email,
        });
      }
      
      // Success! Redirect to dashboard
      router.push('/dashboard');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to rent powerbanks');
      setBulkRenting(false);
    }
  };

  return (
    <div className="min-h-screen bg-shadow text-vellum">
      <Navbar />
      <main className="max-w-7xl mx-auto px-6 py-12">
        <div className="mb-8 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-4xl font-display mb-2">Browse Powerbanks</h1>
            <p className="text-fog">Find available powerbanks at shops near you</p>
          </div>
          <Link
            href="/wallet"
            className="flex items-center gap-2 px-4 py-2 bg-surface rounded-lg border border-line hover:border-mint/50 transition-colors group"
          >
            <Wallet className="w-4 h-4 text-mint" />
            <div className="text-left">
              <p className="text-xs text-fog">Wallet Balance</p>
              <p className="text-sm font-medium tabular group-hover:text-mint transition-colors">
                ₦{balance.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
          </Link>
        </div>

        {/* Info Banner */}
        <div className="mb-8 bg-blue-500/10 border border-blue-500/30 rounded-lg p-6">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-blue-500 flex-shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="text-blue-400 mb-2">
                <strong>How to rent:</strong>
              </p>
              <ol className="list-decimal list-inside space-y-1 text-blue-300/80">
                <li>Check availability at shops below</li>
                <li>Select a specific powerbank or scan a QR code</li>
                <li>Complete payment and start your rental</li>
              </ol>
            </div>
          </div>
        </div>

        {/* QR Scanner Section */}
        {showScanner && (
          <div className="mb-8">
            <div className="bg-surface rounded-xl p-6 shadow-card border border-line">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-display">Scan Powerbank QR Code</h2>
                <button
                  onClick={() => setShowScanner(false)}
                  className="text-fog hover:text-vellum transition-colors"
                >
                  Close Scanner
                </button>
              </div>
              <QRScanner 
                onScan={handleQRScan}
                onError={(error) => console.error('QR Scanner error:', error)}
              />
            </div>
          </div>
        )}

        {!showScanner && (
          <div className="mb-8">
            <button
              onClick={() => setShowScanner(true)}
              className="w-full flex items-center justify-center gap-2 px-6 py-4 bg-mint text-shadow rounded-lg hover:bg-mint/90 transition-colors font-medium shadow-mint"
            >
              <QrCode className="w-5 h-5" />
              Scan QR Code to Rent
            </button>
          </div>
        )}

        {isLoading ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-mint mx-auto"></div>
            <p className="mt-4 text-fog">Loading available powerbanks...</p>
          </div>
        ) : !shops || shops.length === 0 ? (
          <div className="bg-surface rounded-xl p-12 text-center shadow-card border border-line">
            <Package className="w-16 h-16 text-fog mx-auto mb-4" />
            <p className="text-xl font-display mb-2">No powerbanks available</p>
            <p className="text-fog">Check back later for available powerbanks</p>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {shops.map((shop) => {
              const availableCount = shop.powerbanks.length;
              const selectedInThisShop = shop.powerbanks.filter(pb => selectedPowerbanks.includes(pb.id));
              const selectedCount = selectedInThisShop.length;
              
              return (
                <div
                  key={shop.shopId}
                  className="bg-surface rounded-xl p-6 shadow-card border border-line hover:border-mint/50 transition-all"
                >
                  {/* Shop Header */}
                  <div className="flex items-start gap-4 mb-4 pb-4 border-b border-line">
                    <div className="p-3 bg-mint/10 rounded-lg">
                      <Store className="w-6 h-6 text-mint" />
                    </div>
                    <div className="flex-1">
                      <h3 className="text-lg font-display mb-1">Shop Location</h3>
                      <p className="text-sm text-fog flex items-center gap-1">
                        <MapPin className="w-4 h-4" />
                        Shop ID: {shop.shopId.slice(0, 8)}...
                      </p>
                    </div>
                  </div>

                  {/* Availability */}
                  <div className="mb-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm text-fog">Available Powerbanks</span>
                      <span className="text-2xl font-display text-mint">{availableCount}</span>
                    </div>
                    <div className="w-full bg-ink rounded-full h-2">
                      <div
                        className="bg-mint rounded-full h-2 transition-all"
                        style={{ width: `${Math.min(100, (availableCount / 10) * 100)}%` }}
                      ></div>
                    </div>
                  </div>

                  {/* Powerbank List */}
                  <div className="space-y-2 mb-4">
                    <p className="text-xs font-medium text-fog uppercase">Available Units</p>
                    <div className="max-h-32 overflow-y-auto space-y-1">
                      {shop.powerbanks.slice(0, 5).map((pb) => (
                        <div
                          key={pb.id}
                          onClick={() => togglePowerbankSelection(pb.id)}
                          className="flex items-center gap-2 text-sm bg-ink rounded px-3 py-2 cursor-pointer hover:bg-ink/70 transition-colors"
                        >
                          {selectedPowerbanks.includes(pb.id) ? (
                            <CheckSquare className="w-4 h-4 text-mint flex-shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 text-fog flex-shrink-0" />
                          )}
                          <Battery className="w-4 h-4 text-mint" />
                          <span className="text-fog">Powerbank #{pb.number}</span>
                          <span className="ml-auto text-xs text-mint font-medium">
                            {pb.status}
                          </span>
                        </div>
                      ))}
                      {shop.powerbanks.length > 5 && (
                        <p className="text-xs text-fog text-center py-1">
                          + {shop.powerbanks.length - 5} more
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Action */}
                  <div className="space-y-2">
                    {selectedCount > 0 ? (
                      <div className="bg-mint/10 border border-mint/30 rounded-lg p-3">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs text-fog">
                            {selectedCount} powerbank{selectedCount > 1 ? 's' : ''} selected
                          </span>
                          <button
                            onClick={() => {
                              const idsToRemove = selectedInThisShop.map(pb => pb.id);
                              setSelectedPowerbanks(prev => prev.filter(id => !idsToRemove.includes(id)));
                            }}
                            className="text-xs text-fog hover:text-vellum transition-colors"
                          >
                            Clear
                          </button>
                        </div>
                        <button
                          onClick={handleBulkRent}
                          disabled={bulkRenting}
                          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-mint text-shadow rounded-lg hover:bg-mint/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium text-sm"
                        >
                          {bulkRenting ? (
                            <>
                              <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-white"></div>
                              Renting...
                            </>
                          ) : (
                            <>
                              <CheckSquare className="w-4 h-4" />
                              Rent {selectedCount} Selected (₦{pricing?.base_rate_amount ? ((selectedCount * pricing.base_rate_amount) / 100).toFixed(2) : '...'})
                            </>
                          )}
                        </button>
                      </div>
                    ) : (
                      <>
                        {/* Dropdown to select specific powerbank */}
                        <div>
                          <label className="block text-xs text-fog mb-1">Select Powerbank</label>
                          <select
                            className="w-full px-3 py-2 bg-ink border border-line rounded-lg text-sm focus:outline-none focus:border-mint/50 transition-colors"
                            onChange={(e) => {
                              if (e.target.value) {
                                router.push(`/scan?pb=${e.target.value}`);
                              }
                            }}
                            defaultValue=""
                          >
                            <option value="" disabled>Choose a powerbank...</option>
                            {shop.powerbanks.map((pb) => (
                              <option key={pb.id} value={pb.number}>
                                Powerbank #{pb.number}
                              </option>
                            ))}
                          </select>
                        </div>
                        
                        {/* Quick rent first available */}
                        <button
                          onClick={() => router.push(`/scan?pb=${shop.powerbanks[0].number}`)}
                          className="w-full px-4 py-3 bg-mint text-shadow rounded-lg hover:bg-mint/90 transition-colors font-medium flex items-center justify-center gap-2"
                        >
                          <Battery className="w-4 h-4" />
                          Rent First Available
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pricing Info */}
        <div className="mt-12 bg-surface rounded-xl p-8 shadow-card border border-line">
          <h2 className="text-2xl font-display mb-6">Rental Pricing</h2>
          {pricingLoading ? (
            <div className="text-center py-8 text-fog">Loading pricing...</div>
          ) : pricing?.base_rate_amount && pricing?.hourly_overage_amount && pricing?.max_overage_amount ? (
            <>
              <div className="grid md:grid-cols-3 gap-6">
                <div className="text-center p-6 bg-ink rounded-lg">
                  <p className="text-sm text-fog mb-2">Base Rate (24 hours)</p>
                  <p className="text-3xl font-display text-mint">{formatCurrency(pricing.base_rate_amount)}</p>
                </div>
                <div className="text-center p-6 bg-ink rounded-lg">
                  <p className="text-sm text-fog mb-2">Overage Rate (per hour)</p>
                  <p className="text-3xl font-display text-amber-500">{formatCurrency(pricing.hourly_overage_amount)}</p>
                </div>
                <div className="text-center p-6 bg-ink rounded-lg">
                  <p className="text-sm text-fog mb-2">Maximum Overage</p>
                  <p className="text-3xl font-display text-red-500">{formatCurrency(pricing.max_overage_amount)}</p>
                </div>
              </div>
              <p className="mt-6 text-sm text-fog text-center">
                Need more funds?{' '}
                <Link href="/wallet" className="text-mint hover:underline">
                  Top up your wallet
                </Link>
              </p>
            </>
          ) : (
            <div className="text-center py-8 text-seller">Unable to load pricing</div>
          )}
        </div>
      </main>
    </div>
  );
}

export default function BrowsePage() {
  return (
    <AuthGuard>
      <BrowseContent />
    </AuthGuard>
  );
}
