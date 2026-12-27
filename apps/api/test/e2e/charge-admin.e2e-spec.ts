import type { Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { AuditEvent } from '../../src/platform/database/entities/audit-event.entity';
import { User } from '../../src/platform/database/entities/user.entity';
import { UserRole } from '../../src/platform/identity/users/entities/user-role.enum';
import { treasuryRef, userWalletRef } from '../../src/platform/ledger/account-refs';
import { EntryDirection } from '../../src/platform/ledger/entities/entry-direction.enum';
import { LedgerService } from '../../src/platform/ledger/ledger.service';
import { Money } from '../../src/platform/common/money/money';
import { RedisService } from '../../src/platform/redis/redis.service';
import { Accessory } from '../../src/charge/database/entities/accessory.entity';
import { AccessorySale } from '../../src/charge/database/entities/accessory-sale.entity';
import {
  OutstandingBalance,
  OutstandingBalanceReason,
} from '../../src/charge/database/entities/outstanding-balance.entity';
import { Powerbank, PowerbankStatus } from '../../src/charge/database/entities/powerbank.entity';
import { RentalCharge } from '../../src/charge/database/entities/rental-charge.entity';
import { Rental } from '../../src/charge/database/entities/rental.entity';
import { Shop } from '../../src/charge/database/entities/shop.entity';
import { StaffAssignment } from '../../src/charge/database/entities/staff-assignment.entity';
import { CustomerRecord } from '../../src/charge/database/entities/customer-record.entity';

interface Party {
  userId: string;
  email: string;
  accessToken: string;
}

describe('Charge admin controls (e2e)', () => {
  let app: INestApplication;
  let server: Server;
  let db: DataSource;

  const password = 'super-secret-password';

  async function registerAndLogin(role: UserRole = UserRole.USER): Promise<Party> {
    const email = `charge-admin-${randomUUID()}@example.com`;
    await request(server).post('/auth/register').send({ email, password });
    await db.getRepository(User).update({ email }, { emailVerifiedAt: new Date(), role });
    const response = await request(server).post('/auth/login').send({ email, password });
    const body = response.body as { accessToken: string; user: { id: string } };
    return { userId: body.user.id, email, accessToken: body.accessToken };
  }

  async function recordedCustomer(): Promise<Party> {
    const customer = await registerAndLogin();
    await db.getRepository(CustomerRecord).save({
      userId: customer.userId,
      photoStorageKey: `customers/${customer.userId}/photo`,
      address: '12 Herbert Macaulay Way, Yaba',
    });
    const money = Money.of(1_000_000, 'NGN');
    await app.get(LedgerService).postTransaction(
      [
        { accountRef: treasuryRef('NGN'), direction: EntryDirection.DEBIT, money },
        { accountRef: userWalletRef(customer.userId, 'NGN'), direction: EntryDirection.CREDIT, money },
      ],
      { idempotencyKey: `charge-admin-seed:${customer.userId}` },
    );
    return customer;
  }

  async function shopWithPowerbank(): Promise<{ shop: Shop; powerbank: Powerbank }> {
    const shop = await db.getRepository(Shop).save({ name: 'Yaba', location: 'Lagos' });
    const powerbank = await db.getRepository(Powerbank).save({
      shopId: shop.id,
      number: 'PB-1',
      status: PowerbankStatus.AVAILABLE,
      replacementPriceAmount: '1500000',
      replacementPriceCurrency: 'NGN',
    });
    return { shop, powerbank };
  }

  function send(method: 'post' | 'delete', path: string, party: Party, body: object = {}) {
    return request(server)[method](path).set({ Authorization: `Bearer ${party.accessToken}` }).send(body);
  }

  function rent(customer: Party, shop: Shop, powerbank: Powerbank) {
    return send('post', '/rentals/checkout', customer, {
      powerbankId: powerbank.id,
      shopId: shop.id,
      customerEmail: customer.email,
    });
  }

  function setPhoneWaiver(admin: Party, customer: Party, waived: boolean) {
    return request(server)
      .put(`/customers/${customer.userId}/phone-waiver`)
      .set({ Authorization: `Bearer ${admin.accessToken}` })
      .send({ waived, reason: 'SMS codes are not reaching this customer' });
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
  });

  it('waives phone verification for the selected customer only', async () => {
    const admin = await registerAndLogin(UserRole.ADMIN);
    const staff = await registerAndLogin(UserRole.STAFF);
    const customer = await recordedCustomer();
    const other = await recordedCustomer();
    const { shop, powerbank } = await shopWithPowerbank();

    const blocked = await rent(customer, shop, powerbank);
    expect(blocked.status).toBe(403);
    expect((blocked.body as { message: string }).message).toContain('Phone number must be verified');

    expect((await setPhoneWaiver(customer, customer, true)).status).toBe(403);
    expect((await setPhoneWaiver(staff, customer, true)).status).toBe(403);
    expect((await setPhoneWaiver(admin, customer, true)).status).toBe(200);

    const requirements = await request(server)
      .get('/rentals/requirements')
      .set({ Authorization: `Bearer ${customer.accessToken}` });
    expect(requirements.body).toEqual({
      phoneVerificationRequired: false,
      customerRecordRequired: false,
    });

    expect((await rent(other, shop, powerbank)).status).toBe(403);
    expect((await rent(customer, shop, powerbank)).status).toBe(201);
    const user = await db.getRepository(User).findOneByOrFail({ id: customer.userId });
    expect(user.phoneVerifiedAt).toBeNull();

    expect((await setPhoneWaiver(admin, customer, false)).status).toBe(200);
    const again = await shopWithPowerbank();
    expect((await rent(customer, again.shop, again.powerbank)).status).toBe(403);

    const events = await db
      .getRepository(AuditEvent)
      .findBy({ action: 'customer.phone_waiver_changed', entityId: customer.userId });
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      actorId: admin.userId,
      reason: 'SMS codes are not reaching this customer',
    });
  });

  it('deletes a shop with its data, keeping debts, the ledger and other shops', async () => {
    const admin = await registerAndLogin(UserRole.ADMIN);
    const staff = await registerAndLogin(UserRole.STAFF);
    const customer = await recordedCustomer();
    const { shop, powerbank } = await shopWithPowerbank();
    const other = await shopWithPowerbank();
    await setPhoneWaiver(admin, customer, true);

    const accessory = await db.getRepository(Accessory).save({
      shopId: shop.id,
      name: 'Cable',
      priceAmount: '50000',
      priceCurrency: 'NGN',
      stockLevel: 5,
    });
    await db.getRepository(StaffAssignment).save({ shopId: shop.id, userId: staff.userId });
    const sale = await send('post', '/accessories/sales', staff, { accessoryId: accessory.id, quantity: 1 });
    expect(sale.status).toBe(201);

    const checkout = await rent(customer, shop, powerbank);
    expect(checkout.status).toBe(201);
    const rentalId = (checkout.body as { rental: { id: string } }).rental.id;
    const debt = await db.getRepository(OutstandingBalance).save({
      userId: customer.userId,
      amount: '2500',
      currency: 'NGN',
      reason: OutstandingBalanceReason.RENTAL_OVERAGE,
      rentalId,
      clearedAt: null,
    });

    const path = `/shops/${shop.id}`;
    const reason = { reason: 'Closed down' };
    expect((await send('delete', path, staff, reason)).status).toBe(403);
    expect((await send('delete', path, admin)).status).toBe(400);

    const refused = await send('delete', path, admin, reason);
    expect(refused.status).toBe(409);
    expect((refused.body as { code: string }).code).toBe('SHOP_HAS_OPEN_RENTALS');

    expect((await send('post', `/rentals/${rentalId}/checkin`, admin)).status).toBe(200);
    const returned = await db.getRepository(Rental).findOneByOrFail({ id: rentalId });
    expect(await db.getRepository(Powerbank).findOneByOrFail({ id: returned.powerbankId })).toMatchObject({
      status: PowerbankStatus.CHARGING,
    });
    const ledgerBefore = await db.query<unknown[]>('SELECT id FROM ledger_entries ORDER BY id');

    const deleted = await send('delete', path, admin, reason);
    expect(deleted.status).toBe(200);
    expect(deleted.body).toEqual({
      powerbanks: 1,
      rentals: 1,
      accessories: 1,
      accessorySales: 1,
      staffAssignments: 1,
    });

    expect(await db.getRepository(Shop).countBy({ id: shop.id })).toBe(0);
    expect(await db.getRepository(Powerbank).countBy({ shopId: shop.id })).toBe(0);
    expect(await db.getRepository(Rental).countBy({ shopId: shop.id })).toBe(0);
    expect(await db.getRepository(RentalCharge).countBy({ rentalId })).toBe(0);
    expect(await db.getRepository(Accessory).countBy({ shopId: shop.id })).toBe(0);
    expect(await db.getRepository(AccessorySale).countBy({ shopId: shop.id })).toBe(0);
    expect(await db.getRepository(StaffAssignment).countBy({ shopId: shop.id })).toBe(0);

    const keptDebt = await db.getRepository(OutstandingBalance).findOneByOrFail({ id: debt.id });
    expect(keptDebt).toMatchObject({ amount: '2500', rentalId: null, clearedAt: null });
    expect(await db.query('SELECT id FROM ledger_entries ORDER BY id')).toEqual(ledgerBefore);
    expect(await db.getRepository(User).countBy({ id: staff.userId })).toBe(1);
    expect(await db.getRepository(Powerbank).countBy({ id: other.powerbank.id })).toBe(1);

    const events = await db.getRepository(AuditEvent).findBy({ action: 'shop.deleted', entityId: shop.id });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ actorId: admin.userId, reason: 'Closed down' });

    expect((await send('delete', path, admin, reason)).status).toBe(404);
  });

  it('never leaves a rental behind when a checkout races the deletion', async () => {
    const admin = await registerAndLogin(UserRole.ADMIN);
    const customer = await recordedCustomer();
    const { shop, powerbank } = await shopWithPowerbank();
    await setPhoneWaiver(admin, customer, true);

    const [checkout, deletion] = await Promise.all([
      rent(customer, shop, powerbank),
      send('delete', `/shops/${shop.id}`, admin, { reason: 'Closed down' }),
    ]);

    const rented = checkout.status === 201;
    expect([checkout.status, deletion.status]).toEqual(rented ? [201, 409] : [expect.any(Number), 200]);
    expect(checkout.status).toBeLessThan(500);
    expect(await db.getRepository(Shop).countBy({ id: shop.id })).toBe(rented ? 1 : 0);
    expect(await db.getRepository(Rental).countBy({ shopId: shop.id })).toBe(rented ? 1 : 0);
  });
});
