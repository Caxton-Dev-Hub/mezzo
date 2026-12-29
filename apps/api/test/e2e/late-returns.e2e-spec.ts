import type { Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { CustomerRecord } from '../../src/charge/database/entities/customer-record.entity';
import { Powerbank, PowerbankStatus } from '../../src/charge/database/entities/powerbank.entity';
import { Rental, RentalStatus } from '../../src/charge/database/entities/rental.entity';
import { Shop } from '../../src/charge/database/entities/shop.entity';
import { StaffAssignment } from '../../src/charge/database/entities/staff-assignment.entity';
import { RentalsService } from '../../src/charge/rentals/rentals.service';
import { Money } from '../../src/platform/common/money/money';
import { User } from '../../src/platform/database/entities/user.entity';
import { RecognizeStuckRentalBaseCharges1797500000000 } from '../../src/platform/database/migrations/1797500000000-RecognizeStuckRentalBaseCharges';
import { UserRole } from '../../src/platform/identity/users/entities/user-role.enum';
import {
  rentalHoldingRef,
  rentalRevenueRef,
  treasuryRef,
  userWalletRef,
} from '../../src/platform/ledger/account-refs';
import { EntryDirection } from '../../src/platform/ledger/entities/entry-direction.enum';
import { LedgerService } from '../../src/platform/ledger/ledger.service';
import { ReconciliationService } from '../../src/platform/ledger/reconciliation.service';
import { RedisService } from '../../src/platform/redis/redis.service';

interface Party {
  userId: string;
  email: string;
  accessToken: string;
}

const BASE_CHARGE = 60_000;
const MAX_OVERAGE = 60_000;

describe('Late returns (e2e)', () => {
  let app: INestApplication;
  let server: Server;
  let db: DataSource;
  let shop: Shop;
  let staff: Party;
  let admin: Party;

  async function registerAndLogin(role: UserRole = UserRole.USER): Promise<Party> {
    const email = `late-${randomUUID()}@example.com`;
    const password = 'super-secret-password';
    await request(server).post('/auth/register').send({ email, password });
    await db
      .getRepository(User)
      .update({ email }, { emailVerifiedAt: new Date(), phoneVerifiedAt: new Date(), role });
    const response = await request(server).post('/auth/login').send({ email, password });
    const body = response.body as { accessToken: string; user: { id: string } };
    return { userId: body.user.id, email, accessToken: body.accessToken };
  }

  function post(path: string, party: Party, body: object = {}) {
    return request(server)
      .post(path)
      .set({ Authorization: `Bearer ${party.accessToken}` })
      .send(body);
  }

  async function postMoney(from: string, to: string, amount: number): Promise<void> {
    const money = Money.of(amount, 'NGN');
    await app.get(LedgerService).postTransaction(
      [
        { accountRef: from, direction: EntryDirection.DEBIT, money },
        { accountRef: to, direction: EntryDirection.CREDIT, money },
      ],
      { idempotencyKey: randomUUID() },
    );
  }

  async function balanceOf(ref: string): Promise<number> {
    return (await app.get(LedgerService).getBalanceOrZero(ref, 'NGN')).amount;
  }

  async function rentAndRunLate(hoursLate: number, number = '01'): Promise<Rental> {
    const customer = await registerAndLogin();
    await db.getRepository(CustomerRecord).save({
      userId: customer.userId,
      photoStorageKey: `customers/${customer.userId}/photo`,
      address: '12 Herbert Macaulay Way',
    });
    await postMoney(treasuryRef('NGN'), userWalletRef(customer.userId, 'NGN'), 500_000);
    const powerbank = await db.getRepository(Powerbank).save({
      shopId: shop.id,
      number,
      status: PowerbankStatus.AVAILABLE,
      replacementPriceAmount: '1500000',
      replacementPriceCurrency: 'NGN',
    });
    const checkout = await post('/rentals/checkout', customer, {
      powerbankId: powerbank.id,
      shopId: shop.id,
      customerEmail: customer.email,
    });
    expect(checkout.status).toBe(201);
    const { id } = (checkout.body as { rental: { id: string } }).rental;
    await db
      .getRepository(Rental)
      .update({ id }, { dueAt: new Date(Date.now() - hoursLate * 3_600_000 - 60_000) });
    return db.getRepository(Rental).findOneByOrFail({ id });
  }

  async function powerbankStatus(rental: Rental): Promise<PowerbankStatus> {
    return (await db.getRepository(Powerbank).findOneByOrFail({ id: rental.powerbankId })).status;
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
    shop = await db.getRepository(Shop).save({ name: 'Yaba', location: 'Lagos' });
    staff = await registerAndLogin(UserRole.STAFF);
    admin = await registerAndLogin(UserRole.ADMIN);
    await db.getRepository(StaffAssignment).save({ shopId: shop.id, userId: staff.userId });
  });

  it('counts the base charge once and still lets staff check the powerbank in', async () => {
    const rental = await rentAndRunLate(25);
    const revenueBefore = await balanceOf(rentalRevenueRef());

    await app.get(RentalsService).runOverdueAccrual();

    expect(await balanceOf(rentalHoldingRef(rental.id))).toBe(0);
    expect((await balanceOf(rentalRevenueRef())) - revenueBefore).toBe(BASE_CHARGE + MAX_OVERAGE);

    const checkin = await post(`/rentals/${rental.id}/checkin`, staff);

    expect(checkin.status).toBe(200);
    expect(checkin.body).toMatchObject({ status: RentalStatus.RETURNED });
    expect(await powerbankStatus(rental)).toBe(PowerbankStatus.CHARGING);
    expect((await balanceOf(rentalRevenueRef())) - revenueBefore).toBe(BASE_CHARGE + MAX_OVERAGE);

    const replacement = await post(`/rentals/${rental.id}/charge-replacement`, admin, {
      rentalId: rental.id,
    });
    expect(replacement.status).toBe(400);
    expect((await post(`/rentals/${rental.id}/checkin`, staff)).status).toBe(400);
  });

  it('leaves a powerbank alone when it is already out with someone else', async () => {
    const rental = await rentAndRunLate(25);
    await app.get(RentalsService).runOverdueAccrual();
    await db
      .getRepository(Powerbank)
      .update({ id: rental.powerbankId }, { status: PowerbankStatus.RENTED });

    expect((await post(`/rentals/${rental.id}/checkin`, staff)).status).toBe(200);

    expect(await powerbankStatus(rental)).toBe(PowerbankStatus.RENTED);
  });

  it('corrects rentals that got stuck before the fix, once, and touches no other rental', async () => {
    const stuck = await rentAndRunLate(25);
    const open = await rentAndRunLate(2, '02');
    await db.getRepository(Rental).update({ id: stuck.id }, { status: RentalStatus.UNRETURNED });
    const revenueBefore = await balanceOf(rentalRevenueRef());
    const migration = new RecognizeStuckRentalBaseCharges1797500000000();
    const queryRunner = db.createQueryRunner();

    await migration.up(queryRunner);
    await migration.up(queryRunner);
    await queryRunner.release();

    expect(await balanceOf(rentalHoldingRef(stuck.id))).toBe(0);
    expect(await balanceOf(rentalHoldingRef(open.id))).toBe(BASE_CHARGE);
    expect((await balanceOf(rentalRevenueRef())) - revenueBefore).toBe(BASE_CHARGE);
    const report = await app.get(ReconciliationService).reconcile();
    expect(report.globalBalanced).toBe(true);

    expect((await post(`/rentals/${stuck.id}/checkin`, staff)).status).toBe(200);
    expect((await balanceOf(rentalRevenueRef())) - revenueBefore).toBe(BASE_CHARGE);
  });
});
