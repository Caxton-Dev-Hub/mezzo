import type { Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import {
  DeviceChargingPaymentResponse,
  DeviceChargingPriceResponse,
  WalletActivityResponse,
} from '@mezzo/shared-types';
import { AppModule } from '../../src/app.module';
import { Shop } from '../../src/charge/database/entities/shop.entity';
import { StaffAssignment } from '../../src/charge/database/entities/staff-assignment.entity';
import { Money } from '../../src/platform/common/money/money';
import { AuditEvent } from '../../src/platform/database/entities/audit-event.entity';
import { User } from '../../src/platform/database/entities/user.entity';
import { UserRole } from '../../src/platform/identity/users/entities/user-role.enum';
import { deviceChargingRevenueRef, treasuryRef, userWalletRef } from '../../src/platform/ledger/account-refs';
import { EntryDirection } from '../../src/platform/ledger/entities/entry-direction.enum';
import { LedgerService } from '../../src/platform/ledger/ledger.service';
import { ReconciliationService } from '../../src/platform/ledger/reconciliation.service';
import { RedisService } from '../../src/platform/redis/redis.service';

interface Party {
  userId: string;
  email: string;
  accessToken: string;
}

describe('Device charging (e2e)', () => {
  let app: INestApplication;
  let server: Server;
  let db: DataSource;
  let admin: Party;
  let customer: Party;
  let shop: Shop;

  const password = 'super-secret-password';
  const ngn = (amount: number) => ({ amount, currency: 'NGN' });

  async function registerAndLogin(role: UserRole = UserRole.USER): Promise<Party> {
    const email = `device-charging-${randomUUID()}@example.com`;
    await request(server).post('/auth/register').send({ email, password });
    await db.getRepository(User).update({ email }, { emailVerifiedAt: new Date(), role });
    const response = await request(server).post('/auth/login').send({ email, password });
    const body = response.body as { accessToken: string; user: { id: string } };
    return { userId: body.user.id, email, accessToken: body.accessToken };
  }

  function send(method: 'get' | 'post' | 'put', path: string, party: Party, body: object = {}) {
    return request(server)[method](path).set({ Authorization: `Bearer ${party.accessToken}` }).send(body);
  }

  async function fundWallet(party: Party, amount: number): Promise<void> {
    const money = Money.of(amount, 'NGN');
    await app.get(LedgerService).postTransaction(
      [
        { accountRef: treasuryRef('NGN'), direction: EntryDirection.DEBIT, money },
        { accountRef: userWalletRef(party.userId, 'NGN'), direction: EntryDirection.CREDIT, money },
      ],
      { idempotencyKey: randomUUID() },
    );
  }

  async function balanceOf(ref: string): Promise<number> {
    return (await app.get(LedgerService).getBalanceOrZero(ref, 'NGN')).amount;
  }

  function pay(overrides: object = {}) {
    return send('post', '/device-charging/payments', customer, {
      shopId: shop.id,
      device: 'PHONE',
      quantity: 1,
      unitPrice: ngn(15_000),
      idempotencyKey: randomUUID(),
      ...overrides,
    });
  }

  function setPrice(device: string, amount: number, party = admin) {
    return send('put', `/device-charging/prices/${device}`, party, { price: ngn(amount) });
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    server = app.getHttpServer() as Server;
    db = app.get(DataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await app.get(RedisService).flushdb();
    admin = await registerAndLogin(UserRole.ADMIN);
    customer = await registerAndLogin();
    shop = await db.getRepository(Shop).save({ name: 'Yaba', location: 'Lagos' });
  });

  it('starts with the default prices', async () => {
    const response = await send('get', '/device-charging/prices', customer);

    expect(
      (response.body as DeviceChargingPriceResponse[]).map(({ device, price }) => [device, price]),
    ).toEqual([
      ['PHONE', ngn(15_000)],
      ['POWERBANK', ngn(30_000)],
      ['MUSIC_BOX', ngn(15_000)],
      ['TOUCH_LIGHT', ngn(10_000)],
    ]);
  });

  it('pays from the wallet into charging revenue and labels it in the wallet history', async () => {
    await fundWallet(customer, 100_000);
    const revenueBefore = await balanceOf(deviceChargingRevenueRef('NGN'));

    const response = await pay({ device: 'POWERBANK', quantity: 2, unitPrice: ngn(30_000) });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ device: 'POWERBANK', quantity: 2, total: ngn(60_000) });
    expect(await balanceOf(userWalletRef(customer.userId, 'NGN'))).toBe(40_000);
    expect((await balanceOf(deviceChargingRevenueRef('NGN'))) - revenueBefore).toBe(60_000);
    const activity = (await send('get', '/wallet/activity', customer)).body as WalletActivityResponse[];
    expect(activity[0]).toMatchObject({ kind: 'DEVICE_CHARGING', direction: 'OUT', amount: ngn(60_000) });
    expect((await app.get(ReconciliationService).reconcile()).globalBalanced).toBe(true);
  });

  it('never overdraws the wallet or charges twice when requests arrive together', async () => {
    expect((await pay()).status).toBe(409);
    await fundWallet(customer, 45_000);

    const idempotencyKey = randomUUID();
    const repeated = await Promise.all([1, 2, 3].map(() => pay({ idempotencyKey })));
    expect(repeated.map((response) => response.status)).toEqual([201, 201, 201]);
    expect(new Set(repeated.map((response) => (response.body as DeviceChargingPaymentResponse).id)).size).toBe(1);
    expect(await balanceOf(userWalletRef(customer.userId, 'NGN'))).toBe(30_000);

    const racing = await Promise.all([pay({ quantity: 2 }), pay({ quantity: 2 })]);
    expect(racing.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(await balanceOf(userWalletRef(customer.userId, 'NGN'))).toBe(0);
  });

  it('lets only an admin change a price, and never charges a price the customer has not seen', async () => {
    const staff = await registerAndLogin(UserRole.STAFF);
    await fundWallet(customer, 100_000);

    for (const party of [customer, staff]) {
      expect((await setPrice('PHONE', 100, party)).status).toBe(403);
    }
    expect((await setPrice('PHONE', 0)).status).toBe(400);
    expect((await setPrice('LAPTOP', 20_000)).status).toBe(400);

    try {
      expect((await setPrice('PHONE', 20_000)).status).toBe(200);
      const stale = await pay();
      expect(stale.status).toBe(409);
      expect((stale.body as { code: string }).code).toBe('DEVICE_CHARGING_PRICE_CHANGED');
      expect((await pay({ unitPrice: ngn(20_000) })).status).toBe(201);
      expect(await balanceOf(userWalletRef(customer.userId, 'NGN'))).toBe(80_000);
    } finally {
      await setPrice('PHONE', 15_000);
    }

    const event = await db
      .getRepository(AuditEvent)
      .findOneByOrFail({ action: 'device_charging.price_updated', actorId: admin.userId });
    expect(event.entityId).toBe('PHONE');
  });

  it('shows staff the payments at their own shops and customers only their own', async () => {
    const [staff, otherStaff] = [await registerAndLogin(UserRole.STAFF), await registerAndLogin(UserRole.STAFF)];
    await db.getRepository(StaffAssignment).save({ shopId: shop.id, userId: staff.userId });
    await fundWallet(customer, 15_000);
    const { id } = (await pay()).body as DeviceChargingPaymentResponse;

    const list = async (path: string, party: Party) =>
      (await send('get', path, party)).body as DeviceChargingPaymentResponse[];

    expect(await list('/device-charging/payments', staff)).toEqual([
      expect.objectContaining({ id, customerEmail: customer.email }),
    ]);
    expect(await list('/device-charging/payments', otherStaff)).toEqual([]);
    expect((await list('/device-charging/payments', admin)).map((payment) => payment.id)).toContain(id);
    expect(await list('/device-charging/payments/me', customer)).toHaveLength(1);
    expect(await list('/device-charging/payments/me', staff)).toEqual([]);
    expect((await send('get', '/device-charging/payments', customer)).status).toBe(403);
  });

  it('rejects an unknown shop and an invalid quantity without taking money', async () => {
    await fundWallet(customer, 100_000);

    expect((await pay({ shopId: randomUUID() })).status).toBe(404);
    expect((await pay({ quantity: 0 })).status).toBe(400);
    expect((await pay({ quantity: 21 })).status).toBe(400);
    expect(await balanceOf(userWalletRef(customer.userId, 'NGN'))).toBe(100_000);
  });
});
