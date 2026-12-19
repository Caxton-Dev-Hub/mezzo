import type { Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { CustomerIdentity, PresignCustomerPhotoResponse } from '@mezzo/shared-types';
import { AppModule } from '../../src/app.module';
import { CustomerRecord } from '../../src/charge/database/entities/customer-record.entity';
import { Powerbank, PowerbankStatus } from '../../src/charge/database/entities/powerbank.entity';
import { Shop } from '../../src/charge/database/entities/shop.entity';
import { StaffAssignment } from '../../src/charge/database/entities/staff-assignment.entity';
import { Money } from '../../src/platform/common/money/money';
import { AuditEvent } from '../../src/platform/database/entities/audit-event.entity';
import { User } from '../../src/platform/database/entities/user.entity';
import { UserRole } from '../../src/platform/identity/users/entities/user-role.enum';
import { treasuryRef, userWalletRef } from '../../src/platform/ledger/account-refs';
import { EntryDirection } from '../../src/platform/ledger/entities/entry-direction.enum';
import { LedgerService } from '../../src/platform/ledger/ledger.service';
import { RedisService } from '../../src/platform/redis/redis.service';

interface Party {
  userId: string;
  email: string;
  accessToken: string;
}

describe('Customer records (e2e)', () => {
  let app: INestApplication;
  let server: Server;
  let db: DataSource;

  const password = 'super-secret-password';
  const image = readFileSync(join(__dirname, '../fixtures/evidence/plain.png'));
  const details = {
    address: '12 Herbert Macaulay Way, Yaba',
    fullName: 'Ada Obi',
    alternativePhone: '',
    nextOfKinName: null,
    nextOfKinPhone: null,
    workplace: null,
    landmark: null,
    notes: null,
  };

  async function registerAndLogin(role: UserRole = UserRole.USER): Promise<Party> {
    const email = `customers-${randomUUID()}@example.com`;
    await request(server).post('/auth/register').send({ email, password });
    await db
      .getRepository(User)
      .update({ email }, { emailVerifiedAt: new Date(), phoneVerifiedAt: new Date(), role });
    const response = await request(server).post('/auth/login').send({ email, password });
    const body = response.body as { accessToken: string; user: { id: string } };
    return { userId: body.user.id, email, accessToken: body.accessToken };
  }

  function send(method: 'get' | 'post' | 'put' | 'delete', path: string, party: Party, body: object = {}) {
    return request(server)[method](path).set({ Authorization: `Bearer ${party.accessToken}` }).send(body);
  }

  async function uploadPhoto(staff: Party, customer: Party, bytes: Buffer = image): Promise<string> {
    const presign = await send('post', `/customers/${customer.userId}/photo/presign`, staff, {
      mimeType: 'image/png',
    });
    expect(presign.status).toBe(200);
    const { uploadUrl, key } = presign.body as PresignCustomerPhotoResponse;
    const put = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/png' },
      body: bytes,
    });
    expect(put.status).toBe(200);
    return key;
  }

  async function shopWithStaff(): Promise<{ shop: Shop; powerbank: Powerbank; staff: Party }> {
    const staff = await registerAndLogin(UserRole.STAFF);
    const shop = await db.getRepository(Shop).save({ name: 'Yaba', location: 'Lagos' });
    await db.getRepository(StaffAssignment).save({ shopId: shop.id, userId: staff.userId });
    const powerbank = await db.getRepository(Powerbank).save({
      shopId: shop.id,
      number: 'PB-1',
      status: PowerbankStatus.AVAILABLE,
      replacementPriceAmount: '1500000',
      replacementPriceCurrency: 'NGN',
    });
    return { shop, powerbank, staff };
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

  it('blocks a first rental until staff take the photo and address, then lets the customer rent alone', async () => {
    const { shop, powerbank, staff } = await shopWithStaff();
    const customer = await registerAndLogin();
    const money = Money.of(1_000_000, 'NGN');
    await app.get(LedgerService).postTransaction(
      [
        { accountRef: treasuryRef('NGN'), direction: EntryDirection.DEBIT, money },
        { accountRef: userWalletRef(customer.userId, 'NGN'), direction: EntryDirection.CREDIT, money },
      ],
      { idempotencyKey: `customers-seed:${customer.userId}` },
    );
    const checkout = { powerbankId: powerbank.id, shopId: shop.id, customerEmail: customer.email };
    const path = `/customers/${customer.userId}`;

    for (const party of [customer, staff]) {
      const blocked = await send('post', '/rentals/checkout', party, checkout);
      expect(blocked.status).toBe(403);
      expect((blocked.body as { code: string }).code).toBe('CUSTOMER_RECORD_REQUIRED');
    }

    const withoutPhoto = await send('put', `${path}/record`, staff, { ...details, photo: null });
    expect(withoutPhoto.status).toBe(400);
    const key = await uploadPhoto(staff, customer);
    const photo = { key, declaredMime: 'image/png' };
    const withoutAddress = await send('put', `${path}/record`, staff, { ...details, address: ' ', photo });
    expect(withoutAddress.status).toBe(400);

    const saved = await send('put', `${path}/record`, staff, { ...details, photo });
    expect(saved.status).toBe(200);
    const { record } = saved.body as CustomerIdentity;
    expect(record).toMatchObject({
      address: details.address,
      fullName: 'Ada Obi',
      alternativePhone: null,
      capturedBy: staff.email,
    });
    const download = await fetch(record?.photoUrl ?? '');
    expect(Buffer.from(await download.arrayBuffer()).equals(image)).toBe(true);

    expect((await send('post', '/rentals/checkout', customer, checkout)).status).toBe(201);

    const events = await db.getRepository(AuditEvent).findBy({ entityId: customer.userId });
    expect(JSON.stringify(events)).not.toContain('Herbert Macaulay');
  });

  it('keeps records away from customers and unassigned staff', async () => {
    const customer = await registerAndLogin();
    const unassigned = await registerAndLogin(UserRole.STAFF);
    const path = `/customers/${customer.userId}`;

    for (const party of [customer, unassigned]) {
      expect((await send('get', path, party)).status).toBe(403);
      expect((await send('put', `${path}/record`, party, { ...details, photo: null })).status).toBe(403);
    }
  });

  it('replaces the photo, and erases everything when an admin deletes the user', async () => {
    const { staff } = await shopWithStaff();
    const admin = await registerAndLogin(UserRole.ADMIN);
    const customer = await registerAndLogin();
    const path = `/customers/${customer.userId}`;

    const save = async (): Promise<string> => {
      const photo = { key: await uploadPhoto(staff, customer), declaredMime: 'image/png' };
      const response = await send('put', `${path}/record`, staff, { ...details, photo });
      expect(response.status).toBe(200);
      return (response.body as CustomerIdentity).record?.photoUrl ?? '';
    };
    const firstUrl = await save();
    const secondUrl = await save();
    expect((await fetch(firstUrl)).status).toBe(404);
    expect((await fetch(secondUrl)).status).toBe(200);

    const fake = await uploadPhoto(staff, customer, Buffer.from('not a png'));
    const rejected = await send('put', `${path}/record`, staff, {
      ...details,
      photo: { key: fake, declaredMime: 'image/png' },
    });
    expect(rejected.status).toBe(422);

    expect((await send('delete', `/admin/users/${customer.userId}`, admin)).status).toBeLessThan(300);
    expect(await db.getRepository(CustomerRecord).countBy({ userId: customer.userId })).toBe(0);
    expect((await fetch(secondUrl)).status).toBe(404);
  });
});
