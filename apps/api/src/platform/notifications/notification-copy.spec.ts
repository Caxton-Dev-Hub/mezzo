import { NotificationEventType } from './entities/notification-event-type.enum';
import { notificationBody } from './notification-copy';

const ngn = (amount: number) => ({ amount, currency: 'NGN' as const });

describe('notificationBody', () => {
  it('states the amount credited and the new balance', () => {
    expect(
      notificationBody({
        eventType: NotificationEventType.WALLET_CREDITED,
        escrowId: null,
        walletCredit: { credited: ngn(500_000), debtCollected: ngn(0), balance: ngn(1_250_005) },
      }),
    ).toBe('NGN 5,000.00 was added to your Mezzo wallet. New balance: NGN 12,500.05.');
  });

  it('explains a balance reduced by debt collection', () => {
    expect(
      notificationBody({
        eventType: NotificationEventType.WALLET_CREDITED,
        escrowId: null,
        walletCredit: { credited: ngn(500_000), debtCollected: ngn(200_000), balance: ngn(300_000) },
      }),
    ).toBe(
      'NGN 5,000.00 was added to your Mezzo wallet. NGN 2,000.00 went to your unpaid balance. New balance: NGN 3,000.00.',
    );
  });

  it('names the escrow for escrow events', () => {
    expect(
      notificationBody({ eventType: NotificationEventType.FUNDED, escrowId: 'escrow-1' }),
    ).toBe('Escrow funded for escrow escrow-1.');
  });
});
