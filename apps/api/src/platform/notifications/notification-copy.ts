import type { Money } from '@mezzo/shared-types';
import { NotificationEventType } from './entities/notification-event-type.enum';
import { WalletCredit } from './wallet-credit';

export interface NotificationContent {
  eventType: NotificationEventType;
  escrowId: string | null;
  walletCredit?: WalletCredit;
}

const SUBJECTS: Record<NotificationEventType, string> = {
  [NotificationEventType.ESCROW_CREATED]: 'Your escrow invite is ready to share',
  [NotificationEventType.INVITED]: 'You were invited to an escrow',
  [NotificationEventType.AGREED]: 'Both parties agreed on terms',
  [NotificationEventType.FUNDED]: 'Escrow funded',
  [NotificationEventType.SHIPPED]: 'Item marked as shipped',
  [NotificationEventType.DELIVERED]: 'Delivery confirmed',
  [NotificationEventType.INSPECTION_ENDING_SOON]: 'Inspection window ending soon',
  [NotificationEventType.RELEASED]: 'Funds released',
  [NotificationEventType.DISPUTED]: 'A dispute was raised',
  [NotificationEventType.RESOLVED]: 'Your dispute was resolved',
  [NotificationEventType.VERIFICATION_APPROVED]: 'Your verification has been approved',
  [NotificationEventType.VERIFICATION_REJECTED]: 'Your verification needs attention',
  [NotificationEventType.WALLET_CREDITED]: 'Your Mezzo wallet was credited',
};

export function notificationSubject(eventType: NotificationEventType): string {
  return SUBJECTS[eventType];
}

export function notificationBody({ eventType, escrowId, walletCredit }: NotificationContent): string {
  if (walletCredit) {
    return walletCreditBody(walletCredit);
  }
  return `${notificationSubject(eventType)} for escrow ${escrowId}.`;
}

function walletCreditBody({ credited, debtCollected, balance }: WalletCredit): string {
  const debt =
    debtCollected.amount > 0 ? ` ${formatMoney(debtCollected)} went to your unpaid balance.` : '';
  return `${formatMoney(credited)} was added to your Mezzo wallet.${debt} New balance: ${formatMoney(balance)}.`;
}

function formatMoney({ amount, currency }: Money): string {
  const major = Math.floor(amount / 100).toLocaleString('en-US');
  return `${currency} ${major}.${String(amount % 100).padStart(2, '0')}`;
}
