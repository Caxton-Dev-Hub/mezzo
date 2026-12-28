import type { Server } from 'node:http';
import { createHmac, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { CashTopupResponse, StaffCashDetail, StaffCashSummary } from '@mezzo/shared-types';
import { AppModule } from '../../src/app.module';
import {
  OutstandingBalance,
  OutstandingBalanceReason,
} from '../../src/charge/database/entities/outstanding-balance.entity';
import { Shop } from '../../src/charge/database/entities/shop.entity';
import { StaffAssignment } from '../../src/charge/database/entities/staff-assignment.entity';
import { Money } from '../../src/platform/common/money/money';
import { PaymentIntent } from '../../src/platform/database/entities/payment-intent.entity';
import { User } from '../../src/platform/database/entities/user.entity';
import { UserRole } from '../../src/platform/identity/users/entities/user-role.enum';
import { staffAdminClaimRef, treasuryRef, userWalletRef } from '../../src/platform/ledger/account-refs';
import { EntryDirection } from '../../src/platform/ledger/entities/entry-direction.enum';
import { LedgerService } from '../../src/platform/ledger/ledger.service';
import { ReconciliationService } from '../../src/platform/ledger/reconciliation.service';
import { FakeNotificationChannel } from '../../src/platform/notifications/channels/fake-notification.channel';
import { notificationBody } from '../../src/platform/notifications/notification-copy';
import { RedisService } from '../../src/platform/redis/redis.service';

interface Party {
  userId: string;
  accessToken: string;
}

describe('Staff cash (e2e)', () => {
  let app: INestApplication;
  let server: Server;
  let db: DataSource;
  let admin: Party;
  let staff: Party;
  let customer: Party;
  let shop: Shop;

  const password = 'super-secret-password';

  async function registerAndLogin(role: UserRole = UserRole.USER): Promise<Party> {
    const email = `staff-cash-${randomUUID()}@example.com`;
    await request(server).post('/auth/register').send({ email, password });
    await db.getRepository(User).update(
      { email },
      { emailVerifiedAt: new Date(), phone: '08012345678', phoneVerifiedAt: new Date(), role },
    );
    const response = await request(server).post('/auth/login').send({ email, password });
    const body = response.body as { accessToken: string; user: { id: string } };
    return { userId: body.user.id, accessToken: body.accessToken };
  }

  function send(method: 'get' | 'post', path: string, party: Party, body: object = {}) {
    return request(server)[method](path).set({ Authorization: `Bearer ${party.accessToken}` }).send(body);
  }

  const ngn = (amount: number) => ({ amount, currency: 'NGN' });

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

  function credit(amount: number, idempotencyKey: string = randomUUID()) {
    return send('post', `/admin/users/${staff.userId}/credit`, admin, {
      amount,
      reason: 'Float for the shift',
      idempotencyKey,
    });
  }

  async function creditStaff(amount: number): Promise<void> {
    await fundWallet(admin, amount);
    expect((await credit(amount)).status).toBe(200);
  }

  function topUp(amount: number, overrides: object = {}) {
    return send('post', '/staff-cash/topups', staff, {
      customerId: customer.userId,
      shopId: shop.id,
      amount: ngn(amount),
      idempotencyKey: randomUUID(),
      ...overrides,
    });
  }

  function handOver(amount: number, actor = admin) {
    return send('post', `/staff-cash/${staff.userId}/handovers`, actor, {
      amount: ngn(amount),
      reference: 'Counted in shop',
      idempotencyKey: randomUUID(),
    });
  }

  async function walletOf(party: Party): Promise<number> {
    return balanceOf(userWalletRef(party.userId, 'NGN'));
  }

  async function balanceOf(ref: string): Promise<number> {
    return (await app.get(LedgerService).getBalanceOrZero(ref, 'NGN')).amount;
  }

  async function messagesTo(party: Party, count: number) {
    const channel = app.get(FakeNotificationChannel);
    const deadline = Date.now() + 5_000;
    while (Date.now() < deadline) {
      const sent = channel.sent.filter((message) => message.userId === party.userId);
      if (sent.length >= count) {
        return sent.map((message) => ({ channel: message.channel, body: notificationBody(message) }));
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error('Notifications were not delivered in time');
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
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
    staff = await registerAndLogin(UserRole.STAFF);
    customer = await registerAndLogin();
    shop = await db.getRepository(Shop).save({ name: 'Yaba', location: 'Lagos' });
    await db.getRepository(StaffAssignment).save({ shopId: shop.id, userId: staff.userId });
  });

  it('sells the staff wallet for cash, tells the customer, and clears the debt on handover', async () => {
    expect((await topUp(500_000)).status).toBe(409);
    await creditStaff(1_000_000);
    const treasuryBefore = await balanceOf(treasuryRef('NGN'));

    expect((await topUp(700_000)).status).toBe(201);
    expect(await walletOf(customer)).toBe(700_000);
    expect(await walletOf(staff)).toBe(300_000);
    const messages = await messagesTo(customer, 2);
    expect(messages.map((message) => message.channel).sort()).toEqual(['EMAIL', 'SMS']);
    for (const { body } of messages) {
      expect(body).toBe('NGN 7,000.00 was added to your Mezzo wallet. New balance: NGN 7,000.00.');
    }

    const blocked = await topUp(400_000);
    expect(blocked.status).toBe(409);
    expect((blocked.body as { code: string }).code).toBe('STAFF_FLOAT_EXCEEDED');

    expect((await handOver(700_001)).status).toBe(409);
    const partial = await handOver(500_000);
    expect(partial.status).toBe(201);
    expect(partial.body as StaffCashDetail).toMatchObject({
      held: ngn(200_000),
      available: ngn(300_000),
      owed: ngn(500_000),
    });
    expect(await balanceOf(treasuryRef('NGN'))).toBe(treasuryBefore);
    expect(await balanceOf(staffAdminClaimRef(staff.userId, 'NGN'))).toBe(500_000);
    expect(await walletOf(admin)).toBe(0);
    expect((await topUp(300_000)).status).toBe(201);
    expect(await walletOf(staff)).toBe(0);

    const own = (await send('get', '/staff-cash/me', staff)).body as StaffCashDetail;
    expect(own.held).toEqual(ngn(500_000));
    expect(own.topups).toHaveLength(2);
    expect(own.handovers).toHaveLength(1);
    const list = (await send('get', '/staff-cash', admin)).body as StaffCashSummary[];
    expect(list.find((item) => item.staffId === staff.userId)?.held).toEqual(ngn(500_000));
    expect((await app.get(ReconciliationService).reconcile()).globalBalanced).toBe(true);
  });

  it('never overdraws the staff wallet or credits twice when requests arrive together', async () => {
    await creditStaff(1_000_000);

    const racing = await Promise.all([topUp(600_000), topUp(600_000)]);
    expect(racing.map((response) => response.status).sort()).toEqual([201, 409]);

    const idempotencyKey = randomUUID();
    const repeated = await Promise.all([1, 2, 3].map(() => topUp(100_000, { idempotencyKey })));
    expect(new Set(repeated.map((response) => (response.body as CashTopupResponse).id)).size).toBe(1);
    expect(await walletOf(customer)).toBe(700_000);
  });

  it('pays off an old debt from the cash', async () => {
    await creditStaff(1_000_000);
    await db.getRepository(OutstandingBalance).save({
      userId: customer.userId,
      amount: '200000',
      currency: 'NGN',
      reason: OutstandingBalanceReason.RENTAL_OVERAGE,
      rentalId: null,
      clearedAt: null,
    });

    const response = await topUp(500_000);

    expect(response.body as CashTopupResponse).toMatchObject({
      debtCollected: ngn(200_000),
      customerBalance: ngn(300_000),
    });
  });

  it('lets nobody but an admin credit staff or confirm a handover', async () => {
    await creditStaff(1_000_000);
    const colleague = await registerAndLogin(UserRole.STAFF);

    for (const target of [staff, colleague]) {
      expect((await topUp(100_000, { customerId: target.userId })).status).toBe(403);
    }
    expect(await walletOf(staff)).toBe(1_000_000);
    expect(await walletOf(colleague)).toBe(0);
    for (const party of [staff, customer]) {
      expect((await handOver(1, party)).status).toBe(403);
      expect((await send('get', '/staff-cash', party)).status).toBe(403);
    }
    expect((await send('post', '/wallet/fund', staff, { amountKobo: 50_000 })).status).toBe(403);

    expect((await messagesTo(staff, 2))[0].body).toContain('New balance: NGN 10,000.00');
  });

  it('never credits more than the admin wallet holds', async () => {
    expect((await credit(600_000)).status).toBe(409);
    await fundWallet(admin, 1_000_000);

    const racing = await Promise.all([credit(600_000), credit(600_000)]);
    expect(racing.map((response) => response.status).sort()).toEqual([200, 409]);
    const idempotencyKey = randomUUID();
    const repeated = await Promise.all([1, 2, 3].map(() => credit(400_000, idempotencyKey)));
    expect(repeated.map((response) => response.status)).toEqual([200, 200, 200]);

    expect(await walletOf(admin)).toBe(0);
    expect(await walletOf(staff)).toBe(1_000_000);
    expect((await app.get(ReconciliationService).reconcile()).globalBalanced).toBe(true);
  });

  it('does not sell wallet money that no admin advanced', async () => {
    await fundWallet(staff, 500_000);

    expect((await topUp(500_000)).status).toBe(409);
    expect(await walletOf(staff)).toBe(500_000);
  });

  it('holds back an online payment that settles after its owner became staff', async () => {
    const funding = await send('post', '/wallet/fund', customer, { amountKobo: 50_000 });
    const { reference } = funding.body as { reference: string };
    await db.getRepository(User).update({ id: customer.userId }, { role: UserRole.STAFF });

    const rawBody = JSON.stringify({
      event: 'charge.success',
      data: { id: randomUUID(), reference, amount: 50_000, currency: 'NGN', status: 'success' },
    });
    const webhook = await request(server)
      .post('/payments/webhook/paystack')
      .set('Content-Type', 'application/json')
      .set('x-paystack-signature', createHmac('sha512', 'test-paystack-secret-key').update(rawBody).digest('hex'))
      .send(rawBody);

    expect(webhook.status).toBeLessThan(300);
    expect(await walletOf(customer)).toBe(0);
    const intent = await db.getRepository(PaymentIntent).findOneByOrFail({ providerReference: reference });
    expect(intent.status).toBe('QUARANTINED');
  });
});
