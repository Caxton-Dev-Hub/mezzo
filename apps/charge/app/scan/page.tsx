'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Navbar } from '@/components/layout/navbar';
import { useAuth } from '@/lib/auth';
import { getPowerbank, checkout, ApiError } from '@/lib/api-client';
import { Battery, MapPin, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { PhoneVerificationModal } from '@/components/phone-verification-modal';

function ScanContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated, user } = useAuth();
  
  // Support both ?pb={number} and ?powerbank={id} for backwards compatibility
  const powerbankNumber = searchParams.get('pb');
  const powerbankId = searchParams.get('powerbank');
  const scanParam = powerbankNumber || powerbankId;

  const [powerbank, setPowerbank] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [renting, setRenting] = useState(false);
  const [showPhoneModal, setShowPhoneModal] = useState(false);

  useEffect(() => {
    if (!scanParam) {
      setError('Invalid QR code - no powerbank identifier found');
      setLoading(false);
      return;
    }

    // Store the scan parameter (could be number or ID)
    setPowerbank({ 
      id: powerbankId, 
      number: powerbankNumber,
      scanParam 
    });
    setLoading(false);
  }, [scanParam, powerbankId, powerbankNumber]);

  const handleRent = async () => {
    if (!isAuthenticated) {
      const redirectParam = powerbankNumber ? `pb=${powerbankNumber}` : `powerbank=${powerbankId}`;
      router.push(`/login?redirectTo=/scan?${redirectParam}`);
      return;
    }

    if (!scanParam) {
      setError('Cannot start rental - powerbank identifier missing');
      return;
    }

    setRenting(true);
    setError(null);

    try {
      let powerbankData;
      
      // If we have an ID, fetch by ID
      if (powerbankId) {
        powerbankData = await getPowerbank(powerbankId);
      } 
      // If we have a number, fetch all powerbanks and find by number
      // This requires the user to be authenticated (staff/admin endpoint)
      // For customer flow, we'll need to pass the number to checkout and let backend handle it
      else if (powerbankNumber) {
        // For now, we'll pass the number directly and handle validation on backend
        // The checkout endpoint should be updated to accept powerbank number
        const availablePowerbanks = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/powerbanks/available`
        ).then(r => r.json());
        
        powerbankData = availablePowerbanks.items?.find((pb: any) => pb.number === powerbankNumber);
        
        if (!powerbankData) {
          throw new Error('Powerbank not found or not available');
        }
      }

      if (!powerbankData) {
        throw new Error('Could not find powerbank');
      }

      if (!user?.email) {
        throw new Error('User email not found');
      }
      
      await checkout({
        powerbankId: powerbankData.id,
        shopId: powerbankData.shopId,
        customerEmail: user.email,
      });
      router.push('/dashboard/rentals');
    } catch (err) {
      // Check if this is a phone verification error
      if (err instanceof ApiError && err.status === 403) {
        const isPhoneVerificationError =
          err.message.includes('Phone number must be verified') ||
          err.code === 'PHONE_NOT_VERIFIED';
        
        if (isPhoneVerificationError) {
          setShowPhoneModal(true);
          setRenting(false);
          return;
        }
      }
      
      setError(err instanceof Error ? err.message : 'Failed to start rental');
      setRenting(false);
    }
  };

  const handlePhoneVerificationSuccess = () => {
    setShowPhoneModal(false);
    setError(null);
    // Retry the rental checkout
    handleRent();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-ink">
        <Navbar />
        <main className="max-w-2xl mx-auto px-6 py-12">
          <div className="bg-surface rounded-2xl p-12 text-center shadow-card">
            <Loader2 className="w-12 h-12 text-mint mx-auto mb-4 animate-spin" />
            <p className="text-fog">Loading powerbank details...</p>
          </div>
        </main>
      </div>
    );
  }

  if (error || !powerbank) {
    return (
      <div className="min-h-screen bg-ink">
        <Navbar />
        <main className="max-w-2xl mx-auto px-6 py-12">
          <div className="bg-surface rounded-2xl p-8 shadow-card">
            <div className="text-center mb-6">
              <div className="w-16 h-16 bg-danger/10 rounded-full flex items-center justify-center mx-auto mb-4">
                <Battery className="w-8 h-8 text-danger" />
              </div>
              <h1 className="text-2xl font-display mb-2">Invalid QR Code</h1>
              <p className="text-fog">{error || 'This QR code is not valid'}</p>
            </div>
            <Link
              href="/"
              className="block w-full px-6 py-3 bg-mint text-white font-medium rounded-lg hover:bg-mint-deep transition-colors text-center"
            >
              Go to Home
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ink">
      <Navbar />
      <main className="max-w-2xl mx-auto px-6 py-12">
        <div className="bg-surface rounded-2xl shadow-card overflow-hidden">
          {/* Header */}
          <div className="bg-gradient-to-r from-mint/10 to-mint/5 p-8 text-center border-b border-line">
            <div className="w-20 h-20 bg-mint/20 rounded-full flex items-center justify-center mx-auto mb-4">
              <Battery className="w-10 h-10 text-mint" />
            </div>
            <h1 className="text-3xl font-display mb-2">Rent a Powerbank</h1>
            <div className="flex items-center justify-center gap-2 text-fog">
              <MapPin className="w-4 h-4" />
              <span className="text-sm">Mezzo Charge Station</span>
            </div>
          </div>

          {/* Details */}
          <div className="p-8 space-y-6">
            <div className="bg-mint/10 border border-mint/30 rounded-lg p-6 text-center">
              <Battery className="w-12 h-12 text-mint mx-auto mb-3" />
              <p className="text-mint font-medium mb-2">Ready to Rent</p>
              <p className="text-sm text-fog">
                Click below to start your rental. You'll be charged hourly until you return the
                powerbank.
              </p>
            </div>

            {error && (
              <div className="bg-danger/10 border border-danger/30 rounded-lg p-4">
                <p className="text-sm text-danger">{error}</p>
              </div>
            )}

            {/* Action Button */}
            <button
              onClick={handleRent}
              disabled={renting}
              className="w-full px-6 py-4 bg-mint text-white font-medium rounded-lg hover:bg-mint-deep disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-mint flex items-center justify-center gap-2"
            >
              {renting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Starting rental...
                </>
              ) : (
                <>
                  <Battery className="w-5 h-5" />
                  {isAuthenticated ? 'Start Rental' : 'Sign In to Rent'}
                </>
              )}
            </button>

            {!isAuthenticated && (
              <p className="text-xs text-fog text-center">
                You'll be redirected to sign in or create an account
              </p>
            )}
          </div>

          {/* Footer Info */}
          <div className="bg-ink/50 p-6 border-t border-line">
            <p className="text-xs text-fog text-center">
              Scan the QR code on a powerbank to start your rental instantly.
              <br />
              Return it to any Mezzo Charge station within 24 hours.
            </p>
          </div>
        </div>
      </main>

      <PhoneVerificationModal
        isOpen={showPhoneModal}
        onClose={() => setShowPhoneModal(false)}
        onSuccess={handlePhoneVerificationSuccess}
        userPhone={user?.phone ?? undefined}
      />
    </div>
  );
}

export default function ScanPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-ink flex items-center justify-center">
          <Loader2 className="w-8 h-8 text-mint animate-spin" />
        </div>
      }
    >
      <ScanContent />
    </Suspense>
  );
}
