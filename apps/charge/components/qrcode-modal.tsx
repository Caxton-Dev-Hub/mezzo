'use client';

import { X } from 'lucide-react';
import { QRCodeDisplay } from './qrcode-display';
import { useQuery } from '@tanstack/react-query';
import { getShops } from '@/lib/api-client';

interface PowerbankQRModalProps {
  powerbank: {
    id: string;
    number: string;
    shopId: string;
  };
  onClose: () => void;
}

export function PowerbankQRModal({ powerbank, onClose }: PowerbankQRModalProps) {
  const { data: shops } = useQuery({
    queryKey: ['shops'],
    queryFn: getShops,
  });

  const shop = shops?.find((s) => s.id === powerbank.shopId);
  const shopName = shop ? `${shop.name} - ${shop.location}` : 'Loading...';
  
  // Use powerbank number in URL for shorter, cleaner QR codes
  const qrUrl = `${process.env.NEXT_PUBLIC_APP_URL || window.location.origin}/scan?pb=${powerbank.number}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="relative w-full max-w-md mx-4">
        <div className="bg-surface rounded-2xl shadow-2xl border border-line">
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-line">
            <h2 className="text-xl font-display">Powerbank QR Code</h2>
            <button
              onClick={onClose}
              className="p-2 hover:bg-ink rounded-lg transition-colors"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Content */}
          <div className="p-6">
            <QRCodeDisplay
              url={qrUrl}
              title={`Powerbank #${powerbank.number}`}
              subtitle={shopName}
              downloadFileName={`powerbank-${powerbank.number}-qr.png`}
            />
          </div>

          {/* Footer */}
          <div className="p-6 pt-0">
            <p className="text-sm text-fog text-center">
              Print and attach this QR code to the physical powerbank.
              <br />
              Customers can scan it to start a rental.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
