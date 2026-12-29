import type { Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { Money } from '../../src/platform/common/money/money';
import { User } from '../../src/platform/database/entities/user.entity';
import { KycTier } from '../../src/platform/identity/kyc/entities/kyc-tier.enum';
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

describe('What staff can reach (e2e)', () => {
  let app: INestApplication;
  let server: Server;
  let db: DataSource;
  let staff: Party;
  let admin: Party;
  let customer: Party;

  async function registerAndLogin(role: UserRole): Promise<Party> {
    const email = `access-${randomUUID()}@example.com`;
    const password = 'super-secret-password';
    await request(server).post('/auth/register').send({ email, password });
    await db
      .getRepository(User)
      .update({ email }, { emailVerifiedAt: new Date(), role, kycTier: KycTier.TIER_1 });
    const response = await request(server).post('/auth/login').send({ email, password });
    const body = response.body as { accessToken: string; user: { id: string } };
    return { userId: body.user.id, email, accessToken: body.accessToken };
  }

  function send(
    method: 'get' | 'post' | 'put' | 'patch',
    path: string,
    party: Party,
    body: object = {},
  ) {
    return request(server)
      [method](path)
      .set({ Authorization: `Bearer ${party.accessToken}` })
      .send(body);
  }

  async function searchEmails(party: Party, query: string): Promise<string[]> {
    const response = await send('get', `/users/search?${query}`, party);
    expect(response.status).toBe(200);
    return (response.body as { email: string }[]).map(({ email }) => email);
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    server = app.getHttpServer() as Server;
    db = app.get(DataSource);
    await app.get(RedisService).flushdb();
    staff = await registerAndLogin(UserRole.STAFF);
    admin = await registerAndLogin(UserRole.ADMIN);
    customer = await registerAndLogin(UserRole.USER);
  });

  afterAll(async () => {
    await app.close();
  });

  it('keeps ID submissions and business revenue to admins', async () => {
    const submission = await send('post', '/shops/verifications', customer, {
      fullName: 'Ada Obi',
      phoneNumber: '+2348012345678',
      photoStorageKey: `verifications/${customer.userId}/photo`,
    });
    const { id } = submission.body as { id: string };

    for (const path of [
      '/shops/verifications',
      `/shops/verifications/${id}`,
      '/admin/dashboard/statistics',
    ]) {
      expect((await send('get', path, staff)).status).toBe(403);
      expect((await send('get', path, admin)).status).toBe(200);
    }
  });

  it('lets staff search customers only, and only by typing part of an email', async () => {
    expect(await searchEmails(staff, `q=${customer.email}`)).toEqual([customer.email]);
    expect(await searchEmails(staff, `q=${admin.email}&role=ADMIN`)).toEqual([]);
    expect(await searchEmails(admin, `q=${staff.email}&role=STAFF`)).toEqual([staff.email]);
    expect((await send('get', '/users/search?q=', staff)).status).toBe(400);
  });

  it('lets staff set a nickname for a customer but not for an admin', async () => {
    const rename = (party: Party) =>
      send('patch', `/admin/users/${party.userId}/nickname`, staff, { nickname: 'Joe' });

    expect((await rename(customer)).status).toBe(200);
    expect((await rename(admin)).body).toMatchObject({ code: 'STAFF_NICKNAME_EDIT_NOT_ALLOWED' });
  });

  it('refuses to pay a staff float out to a bank account', async () => {
    const wallet = userWalletRef(staff.userId, 'NGN');
    const money = Money.of(300_000, 'NGN');
    await app.get(LedgerService).postTransaction(
      [
        { accountRef: treasuryRef('NGN'), direction: EntryDirection.DEBIT, money },
        { accountRef: wallet, direction: EntryDirection.CREDIT, money },
      ],
      { idempotencyKey: randomUUID() },
    );
    await send('put', '/payouts/account', staff, { bankCode: '058', accountNumber: '0123456789' });

    const payout = await send('post', '/payouts', staff, {
      amount: { amount: 300_000, currency: 'NGN' },
      idempotencyKey: randomUUID(),
    });

    expect(payout.status).toBe(403);
    expect(payout.body).toMatchObject({ code: 'STAFF_PAYOUT_NOT_ALLOWED' });
    expect((await app.get(LedgerService).getBalance(wallet)).amount).toBe(300_000);
  });

  it('refuses and deletes an upload over the limit', async () => {
    const presign = await send('post', '/kyc/documents/presign', customer, {
      documentType: 'GOVERNMENT_ID',
      mimeType: 'image/png',
    });
    const { uploadUrl, key } = presign.body as { uploadUrl: string; key: string };
    const upload = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/png' },
      body: Buffer.alloc(25 * 1024 * 1024 + 1),
    });
    expect(upload.status).toBe(200);
    const confirm = () =>
      send('post', '/kyc/documents/confirm', customer, {
        key,
        documentType: 'GOVERNMENT_ID',
        declaredMime: 'image/png',
      });

    expect((await confirm()).status).toBe(413);
    expect((await confirm()).status).toBe(404);
  });
});
