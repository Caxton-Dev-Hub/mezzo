import { EntityManager } from 'typeorm';
import { PaymentIntent } from '../database/entities/payment-intent.entity';
import { PaymentPurposeHandler, PaymentPurposeRegistry } from './payment-purpose.registry';

function handlerFor(purpose: PaymentPurposeHandler['purpose']): {
  handler: PaymentPurposeHandler;
  onSettled: jest.Mock;
} {
  const onSettled = jest.fn().mockResolvedValue(undefined);
  return { handler: { purpose, onSettled }, onSettled };
}

describe('PaymentPurposeRegistry', () => {
  const manager = {} as EntityManager;

  it('runs only the handlers registered for the intent purpose, with the transaction', async () => {
    const registry = new PaymentPurposeRegistry();
    const wallet = handlerFor('WALLET');
    const escrow = handlerFor('ESCROW');
    registry.register(wallet.handler);
    registry.register(escrow.handler);
    const intent = { id: 'intent-1', fundingType: 'WALLET' } as PaymentIntent;

    await registry.settle(intent, manager);

    expect(wallet.onSettled).toHaveBeenCalledWith(intent, manager);
    expect(escrow.onSettled).not.toHaveBeenCalled();
  });

  it('does nothing for a purpose with no handlers', async () => {
    const registry = new PaymentPurposeRegistry();
    const wallet = handlerFor('WALLET');
    registry.register(wallet.handler);

    await registry.settle({ id: 'intent-1', fundingType: 'ESCROW' } as PaymentIntent, manager);

    expect(wallet.onSettled).not.toHaveBeenCalled();
  });
});
