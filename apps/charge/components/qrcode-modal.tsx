'use client';

import { QrCode } from 'lucide-react';
import { Modal } from './ui/modal';
import { QRCodeDisplay } from './qrcode-display';
import type { PowerbankDto } from '@/lib/api-client';
import { useShopDirectory } from '@/hooks/queries';
import { siteUrl } from '@/lib/site';

interface PowerbankQRModalProps {
  powerbank: PowerbankDto | null;
  onClose: () => void;
}

export function PowerbankQRModal({ powerbank, onClose }: PowerbankQRModalProps) {
  const { shopName } = useShopDirectory();

  return (
    <Modal
      open={powerbank !== null}
      onClose={onClose}
      title="Powerbank QR code"
      description="Print this and stick it on the unit. Customers scan it to start a rental."
      icon={<QrCode className="h-5 w-5" />}
    >
      {powerbank ? (
        <QRCodeDisplay
          url={`${siteUrl()}/scan?powerbank=${powerbank.id}`}
          title={`Powerbank #${powerbank.number}`}
          subtitle={shopName(powerbank.shopId)}
          downloadFileName={`powerbank-${powerbank.number}-qr.png`}
        />
      ) : null}
    </Modal>
  );
}
