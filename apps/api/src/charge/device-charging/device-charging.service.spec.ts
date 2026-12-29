import { DataSource, In, Repository } from 'typeorm';
import { PayForDeviceChargingDto } from '@mezzo/shared-types';
import { AuditService } from '../../platform/audit/audit.service';
import { Money } from '../../platform/common/money/money';
import { UserRole } from '../../platform/identity/users/entities/user-role.enum';
import { UsersService } from '../../platform/identity/users/users.service';
import { LedgerService } from '../../platform/ledger/ledger.service';
import { DeviceChargingPayment } from '../database/entities/device-charging-payment.entity';
import { DeviceChargingPrice } from '../database/entities/device-charging-price.entity';
import { ShopNotFoundError } from '../shops/shops.errors';
import { ShopsService } from '../shops/shops.service';
import {
  DeviceChargingInsufficientBalanceError,
  DeviceChargingPriceChangedError,
  DeviceChargingRequestReusedError,
} from './device-charging.errors';
import { DeviceChargingService } from './device-charging.service';

const CUSTOMER_ID = 'customer-1';
const NOW = new Date('2026-12-29T10:00:00Z');

const payDto: PayForDeviceChargingDto = {
  shopId: 'shop-1',
  device: 'PHONE',
  quantity: 2,
  unitPrice: { amount: 15_000, currency: 'NGN' },
  idempotencyKey: 'key-1',
};

const existingPayment = {
  id: 'payment-1',
  customerId: CUSTOMER_ID,
  shopId: 'shop-1',
  device: 'PHONE',
  quantity: 2,
  unitPriceAmount: '15000',
  totalAmount: '30000',
  currency: 'NGN',
  idempotencyKey: 'key-1',
  ledgerPostingId: 'posting-1',
  createdAt: NOW,
} as DeviceChargingPayment;

function buildPrice(overrides: Partial<DeviceChargingPrice> = {}): DeviceChargingPrice {
  return { device: 'PHONE', priceAmount: '15000', priceCurrency: 'NGN', updatedAt: NOW, ...overrides };
}

function buildHarness(options: { wallet?: number; existing?: DeviceChargingPayment } = {}) {
  const manager = {
    findOne: jest.fn().mockResolvedValue(options.existing ?? null),
    findOneOrFail: jest.fn().mockResolvedValue(buildPrice()),
    create: (_entity: unknown, row: object) => row,
    save: jest.fn((_entity: unknown, row: object) => Promise.resolve({ createdAt: NOW, ...row })),
  };
  const findPrices = jest.fn();
  const findPayments = jest.fn().mockResolvedValue([existingPayment]);
  const getShop = jest.fn().mockResolvedValue({ id: 'shop-1' });
  const postTransaction = jest.fn().mockResolvedValue({ id: 'posting-1' });
  const auditRecord = jest.fn();

  const service = new DeviceChargingService(
    { find: findPrices } as unknown as Repository<DeviceChargingPrice>,
    { find: findPayments } as unknown as Repository<DeviceChargingPayment>,
    { getShop, getStaffShopIds: jest.fn().mockResolvedValue(['shop-1']) } as unknown as ShopsService,
    {
      findEmailsByIds: jest.fn().mockResolvedValue(new Map([[CUSTOMER_ID, 'ada@example.com']])),
    } as unknown as UsersService,
    {
      getBalanceForUpdate: jest.fn().mockResolvedValue({ amount: options.wallet ?? 100_000, currency: 'NGN' }),
      postTransaction,
    } as unknown as LedgerService,
    { record: auditRecord } as unknown as AuditService,
    { transaction: (work: (tx: unknown) => unknown) => work(manager) } as unknown as DataSource,
  );

  return { service, manager, findPrices, findPayments, getShop, postTransaction, auditRecord };
}

describe('DeviceChargingService', () => {
  describe('pay', () => {
    it('moves the total from the wallet to charging revenue and records the payment', async () => {
      const { service, manager, postTransaction } = buildHarness();

      const response = await service.pay(CUSTOMER_ID, payDto);

      const money = Money.of(30_000, 'NGN');
      expect(postTransaction).toHaveBeenCalledWith(
        [
          { accountRef: `user:${CUSTOMER_ID}:wallet:NGN`, direction: 'DEBIT', money },
          { accountRef: 'platform:device_charging_revenue:NGN', direction: 'CREDIT', money },
        ],
        { idempotencyKey: `device-charging:${response.id}`, correlationId: response.id },
        manager,
      );
      expect(manager.save).toHaveBeenCalledWith(
        DeviceChargingPayment,
        expect.objectContaining({ unitPriceAmount: '15000', totalAmount: '30000', ledgerPostingId: 'posting-1' }),
      );
      expect(response).toMatchObject({
        customerEmail: 'ada@example.com',
        device: 'PHONE',
        quantity: 2,
        total: { amount: 30_000, currency: 'NGN' },
      });
    });

    it('accepts a wallet holding exactly the total and refuses one kobo less', async () => {
      await expect(buildHarness({ wallet: 30_000 }).service.pay(CUSTOMER_ID, payDto)).resolves.toBeDefined();

      const short = buildHarness({ wallet: 29_999 });
      await expect(short.service.pay(CUSTOMER_ID, payDto)).rejects.toThrow(DeviceChargingInsufficientBalanceError);
      expect(short.postTransaction).not.toHaveBeenCalled();
    });

    it('refuses to charge a price the customer has not seen', async () => {
      const { service, manager, postTransaction } = buildHarness();
      manager.findOneOrFail.mockResolvedValue(buildPrice({ priceAmount: '20000' }));

      await expect(service.pay(CUSTOMER_ID, payDto)).rejects.toThrow(DeviceChargingPriceChangedError);
      expect(postTransaction).not.toHaveBeenCalled();
    });

    it('returns the first payment when the same request is repeated, even after the price changes', async () => {
      const { service, manager, postTransaction } = buildHarness({ existing: existingPayment, wallet: 0 });
      manager.findOneOrFail.mockResolvedValue(buildPrice({ priceAmount: '20000' }));

      await expect(service.pay(CUSTOMER_ID, payDto)).resolves.toMatchObject({ id: 'payment-1' });
      expect(postTransaction).not.toHaveBeenCalled();
    });

    it.each<Partial<PayForDeviceChargingDto>>([
      { shopId: 'shop-2' },
      { device: 'POWERBANK' },
      { quantity: 1 },
      { unitPrice: { amount: 10_000, currency: 'NGN' } },
    ])('refuses a reused key for a different payment: %j', async (change) => {
      const { service } = buildHarness({ existing: existingPayment });

      await expect(service.pay(CUSTOMER_ID, { ...payDto, ...change })).rejects.toThrow(
        DeviceChargingRequestReusedError,
      );
    });

    it('takes no money for a shop that does not exist', async () => {
      const { service, getShop, postTransaction } = buildHarness();
      getShop.mockRejectedValue(new ShopNotFoundError('shop-1'));

      await expect(service.pay(CUSTOMER_ID, payDto)).rejects.toThrow(ShopNotFoundError);
      expect(postTransaction).not.toHaveBeenCalled();
    });
  });

  describe('prices', () => {
    it('lists prices in a fixed order', async () => {
      const { service, findPrices } = buildHarness();
      findPrices.mockResolvedValue([buildPrice({ device: 'TOUCH_LIGHT', priceAmount: '10000' }), buildPrice()]);

      const prices = await service.listPrices();

      expect(prices.map(({ device, price }) => [device, price.amount])).toEqual([
        ['PHONE', 15_000],
        ['TOUCH_LIGHT', 10_000],
      ]);
    });

    it('saves a new price and audits the change in the same transaction', async () => {
      const { service, manager, auditRecord } = buildHarness();

      const response = await service.updatePrice('admin-1', 'PHONE', {
        price: { amount: 20_000, currency: 'NGN' },
      });

      expect(response.price).toEqual({ amount: 20_000, currency: 'NGN' });
      expect(auditRecord).toHaveBeenCalledWith(
        {
          actorId: 'admin-1',
          action: 'device_charging.price_updated',
          entityType: 'DeviceChargingPrice',
          entityId: 'PHONE',
          before: { amount: 15_000, currency: 'NGN' },
          after: { amount: 20_000, currency: 'NGN' },
        },
        manager,
      );
    });
  });

  describe('payment lists', () => {
    const page = { order: { createdAt: 'DESC' }, take: 50 };
    const actor = { id: 'actor-1', email: 'actor@example.com' };

    it.each([
      [UserRole.ADMIN, {}],
      [UserRole.STAFF, { shopId: In(['shop-1']) }],
    ])('scopes shop payments for %s', async (role, where) => {
      const { service, findPayments } = buildHarness();

      await service.listShopPayments({ ...actor, role });

      expect(findPayments).toHaveBeenCalledWith({ where, ...page });
    });

    it('shows a customer only their own payments', async () => {
      const { service, findPayments } = buildHarness();

      await service.listOwnPayments(CUSTOMER_ID);

      expect(findPayments).toHaveBeenCalledWith({ where: { customerId: CUSTOMER_ID }, ...page });
    });
  });
});
