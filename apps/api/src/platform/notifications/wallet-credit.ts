import type { Money } from '@mezzo/shared-types';

export interface WalletCredit {
  credited: Money;
  debtCollected: Money;
  balance: Money;
}
