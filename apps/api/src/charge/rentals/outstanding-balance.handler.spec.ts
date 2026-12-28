import { EntityManager } from 'typeorm';
import { OutstandingBalanceHandler } from './outstanding-balance.handler';
import { OutstandingBalance } from '../database/entities/outstanding-balance.entity';
import { PaymentIntent } from '../../platform/database/entities/payment-intent.entity';
import { LedgerService } from '../../platform/ledger/ledger.service';
import { PaymentPurposeRegistry } from '../../platform/payments/payment-purpose.registry';
import { EntryDirection } from '../../platform/ledger/entities/entry-direction.enum';
import { rentalRevenueRef, userWalletRef } from '../../platform/ledger/account-refs';
import { Money } from '../../platform/common/money/money';

const USER_ID = 'user-1';

function debt(id: string, amount: number): OutstandingBalance {
  return { id, userId: USER_ID, amount: String(amount), currency: 'NGN', clearedAt: null } as OutstandingBalance;
}

function buildHarness(debts: OutstandingBalance[], walletBalances: number[]) {
  const register = jest.fn();
  const registry = { register } as unknown as PaymentPurposeRegistry;
  const getBalanceForUpdate = jest.fn();
  for (const amount of walletBalances) {
    getBalanceForUpdate.mockResolvedValueOnce({ amount, currency: 'NGN' });
  }
  const postTransaction = jest.fn().mockResolvedValue({ id: 'posting-1' });
  const ledgerService = { getBalanceForUpdate, postTransaction } as unknown as LedgerService;
  const find = jest.fn().mockResolvedValue(debts);
  const save = jest.fn().mockResolvedValue(undefined);
  const manager = { find, save } as unknown as EntityManager;

  return {
    handler: new OutstandingBalanceHandler(registry, ledgerService),
    register,
    getBalanceForUpdate,
    postTransaction,
    find,
    save,
    manager,
  };
}

const topUp = { id: 'intent-1', buyerId: USER_ID, currency: 'NGN', fundingType: 'WALLET' } as PaymentIntent;

describe('OutstandingBalanceHandler', () => {
  it('registers itself for wallet top-ups', () => {
    const harness = buildHarness([], []);

    harness.handler.onModuleInit();

    expect(harness.handler.purpose).toBe('WALLET');
    expect(harness.register).toHaveBeenCalledWith(harness.handler);
  });

  it('reports only what it collected when the wallet runs short', async () => {
    const harness = buildHarness([debt('b1', 5_000), debt('b2', 9_000)], [10_000, 5_000]);

    await expect(harness.handler.collect(USER_ID, 'NGN', harness.manager)).resolves.toEqual(
      Money.of(5_000, 'NGN'),
    );
  });

  it('reads the wallet inside the top-up transaction and moves each covered debt to rental revenue, oldest first', async () => {
    const first = debt('b1', 5_000);
    const second = debt('b2', 3_000);
    const harness = buildHarness([first, second], [10_000, 5_000]);

    await harness.handler.onSettled(topUp, harness.manager);

    expect(harness.find).toHaveBeenCalledWith(
      OutstandingBalance,
      expect.objectContaining({ order: { createdAt: 'ASC' } }),
    );
    expect(harness.getBalanceForUpdate).toHaveBeenCalledWith(userWalletRef(USER_ID, 'NGN'), 'NGN', harness.manager);
    expect(harness.postTransaction).toHaveBeenNthCalledWith(
      1,
      [
        { accountRef: userWalletRef(USER_ID, 'NGN'), direction: EntryDirection.DEBIT, money: Money.of(5_000, 'NGN') },
        { accountRef: rentalRevenueRef(), direction: EntryDirection.CREDIT, money: Money.of(5_000, 'NGN') },
      ],
      { idempotencyKey: 'clear-balance:b1', correlationId: 'b1' },
      harness.manager,
    );
    expect(harness.postTransaction).toHaveBeenNthCalledWith(
      2,
      expect.anything(),
      { idempotencyKey: 'clear-balance:b2', correlationId: 'b2' },
      harness.manager,
    );
    expect(first.clearedAt).toBeInstanceOf(Date);
    expect(second.clearedAt).toBeInstanceOf(Date);
  });

  it('stops at the first debt the wallet cannot cover, leaving it and later ones open', async () => {
    const first = debt('b1', 5_000);
    const second = debt('b2', 10_000);
    const third = debt('b3', 1_000);
    const harness = buildHarness([first, second, third], [5_000, 0]);

    await harness.handler.onSettled(topUp, harness.manager);

    expect(harness.postTransaction).toHaveBeenCalledTimes(1);
    expect(first.clearedAt).toBeInstanceOf(Date);
    expect(second.clearedAt).toBeNull();
    expect(third.clearedAt).toBeNull();
  });

  it('does nothing when the customer owes nothing', async () => {
    const harness = buildHarness([], []);

    await harness.handler.onSettled(topUp, harness.manager);

    expect(harness.postTransaction).not.toHaveBeenCalled();
    expect(harness.save).not.toHaveBeenCalled();
  });
});
