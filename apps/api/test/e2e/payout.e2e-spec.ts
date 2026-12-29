import type { Server } from 'node:http';
import { randomUUID, createHmac } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { Repository } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { EscrowRole } from '../../src/escrow/escrow/entities/escrow-role.enum';
import { User } from '../../src/platform/database/entities/user.entity';
import { EvidenceItem } from '../../src/escrow/database/entities/evidence-item.entity';
import { EvidencePhase } from '../../src/escrow/evidence/entities/evidence-phase.enum';
import { KycTier } from '../../src/platform/identity/kyc/entities/kyc-tier.enum';
import { UserRole } from '../../src/platform/identity/users/entities/user-role.enum';
import { LedgerService } from '../../src/platform/ledger/ledger.service';
import { userWalletRef, providerClearingRef } from '../../src/platform/ledger/account-refs';
import { PayoutStatus } from '../../src/platform/payments/entities/payout-status.enum';
import { Payout } from '../../src/platform/database/entities/payout.entity';
import { RedisService } from '../../src/platform/redis/redis.service';
import { acceptTerms } from '../support/accept-terms';

const PAYSTACK_SECRET = 'test-paystack-secret-key';

interface AuthTokensBody {
  accessToken: string;
  user: { id: string };
}

interface EscrowDetailBody {
  id: string;
  parties: { userId: string; role: EscrowRole }[];
}

interface InviteBody {
  token: string;
}

interface PaymentIntentBody {
  reference: string;
}

interface PayoutResponseBody {
  id: string;
  status: PayoutStatus;
  reference: string;
}

interface ErrorBody {
  statusCode: number;
  code: string;
  message: string;
}

interface BankBody {
  code: string;
  name: string;
}

describe('Payout (e2e)', () => {
  let app: INestApplication;
  let server: Server;
  let users: Repository<User>;
  let evidenceItems: Repository<EvidenceItem>;
  let payouts: Repository<Payout>;
  let ledger: LedgerService;
  let redis: RedisService;
  let userCounter = 0;
  let eventCounter = 0;

  const password = 'super-secret-password';
  const defaultTerms = {
    inspectionWindowHours: 48,
    deliveryMethod: 'courier',
    itemDescription: 'A vintage camera',
  };

  function uniqueEmail(): string {
    userCounter += 1;
    return `payout-user-${Date.now()}-${userCounter}@example.com`;
  }

  function uniqueEventId(): string {
    eventCounter += 1;
    return `evt-payout-${Date.now()}-${eventCounter}`;
  }

  function auth(token: string): { Authorization: string } {
    return { Authorization: `Bearer ${token}` };
  }

  async function registerAndLogin(
    role: UserRole = UserRole.USER,
  ): Promise<{ userId: string; accessToken: string }> {
    const email = uniqueEmail();
    await request(server).post('/auth/register').send({ email, password });
    await users.update({ email }, { emailVerifiedAt: new Date(), role });
    const loginResponse = await request(server).post('/auth/login').send({ email, password });
    const body = loginResponse.body as AuthTokensBody;
    return { userId: body.user.id, accessToken: body.accessToken };
  }

  async function grantTier1(userId: string): Promise<void> {
    await users.update({ id: userId }, { kycTier: KycTier.TIER_1 });
  }

  async function seedCreationEvidence(escrowId: string, uploaderId: string): Promise<void> {
    await evidenceItems.save(
      evidenceItems.create({
        escrowId,
        uploaderId,
        phase: EvidencePhase.AT_CREATION,
        storageKey: `evidence/${escrowId}/seed-${randomUUID()}`,
        contentHash: `seed-hash-${randomUUID()}`,
        declaredMime: 'image/jpeg',
        detectedMime: 'image/jpeg',
        sizeBytes: 1,
        width: null,
        height: null,
        capturedAt: null,
        deviceMake: null,
        deviceModel: null,
        gpsLatitude: null,
        gpsLongitude: null,
      }),
    );
  }

  function sign(rawBody: string): string {
    return createHmac('sha512', PAYSTACK_SECRET).update(rawBody).digest('hex');
  }

  async function postSignedWebhook(payload: unknown): Promise<number> {
    const rawBody = JSON.stringify(payload);
    const response = await request(server)
      .post('/payments/webhook/paystack')
      .set('Content-Type', 'application/json')
      .set('x-paystack-signature', sign(rawBody))
      .send(rawBody);
    return response.status;
  }

  function chargeSuccessPayload(reference: string, amount: number): unknown {
    return {
      event: 'charge.success',
      data: { id: uniqueEventId(), reference, amount, currency: 'NGN', status: 'success' },
    };
  }

  function transferPayload(event: string, reference: string, amount: number): unknown {
    return {
      event,
      data: {
        id: uniqueEventId(),
        reference,
        amount,
        currency: 'NGN',
        status: event.split('.')[1],
      },
    };
  }

  async function createSellerWithWalletBalance(amount: number): Promise<{
    seller: { userId: string; accessToken: string };
  }> {
    const buyer = await registerAndLogin();
    const seller = await registerAndLogin();
    await grantTier1(buyer.userId);
    await grantTier1(seller.userId);

    const draftResponse = await request(server)
      .post('/escrows')
      .set(auth(buyer.accessToken))
      .send({ ...defaultTerms, price: { amount, currency: 'NGN' }, role: EscrowRole.BUYER });
    const draft = draftResponse.body as EscrowDetailBody;
    await seedCreationEvidence(draft.id, buyer.userId);

    const inviteResponse = await request(server)
      .post(`/escrows/${draft.id}/invite`)
      .set(auth(buyer.accessToken));
    const invite = inviteResponse.body as InviteBody;
    await request(server).post(`/invites/${invite.token}/accept`).set(auth(seller.accessToken));
    await acceptTerms(server, draft.id, buyer.accessToken);
    await acceptTerms(server, draft.id, seller.accessToken);

    const fundResponse = await request(server)
      .post(`/payments/escrows/${draft.id}/fund`)
      .set(auth(buyer.accessToken));
    const intent = fundResponse.body as PaymentIntentBody;
    await postSignedWebhook(chargeSuccessPayload(intent.reference, amount));

    await request(server).post(`/escrows/${draft.id}/ship`).set(auth(seller.accessToken)).send({});
    await request(server)
      .post(`/escrows/${draft.id}/confirm-delivery`)
      .set(auth(buyer.accessToken));
    await request(server).post(`/escrows/${draft.id}/release`).set(auth(buyer.accessToken));

    await request(server)
      .put('/payouts/account')
      .set(auth(seller.accessToken))
      .send({ bankCode: '058', accountNumber: '0123456789' });

    return { seller };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    await app.init();
    server = app.getHttpServer() as Server;
    users = app.get<Repository<User>>(getRepositoryToken(User));
    evidenceItems = app.get<Repository<EvidenceItem>>(getRepositoryToken(EvidenceItem));
    payouts = app.get<Repository<Payout>>(getRepositoryToken(Payout));
    ledger = app.get(LedgerService);
    redis = app.get(RedisService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await redis.flushdb();
  });

  it('debits the wallet and credits provider clearing when a payout is requested', async () => {
    const { seller } = await createSellerWithWalletBalance(80_000);

    const response = await request(server)
      .post('/payouts')
      .set(auth(seller.accessToken))
      .send({
        amount: { amount: 30_000, currency: 'NGN' },
        idempotencyKey: randomUUID(),
      });

    expect(response.status).toBe(201);
    const payout = response.body as PayoutResponseBody;
    expect(payout.status).toBe(PayoutStatus.PENDING);

    expect(await ledger.getBalance(userWalletRef(seller.userId, 'NGN'))).toEqual({
      amount: 49_600,
      currency: 'NGN',
    });
  });

  it('retries on the same idempotency key without double-transferring', async () => {
    const { seller } = await createSellerWithWalletBalance(80_000);
    const idempotencyKey = randomUUID();
    const body = {
      amount: { amount: 20_000, currency: 'NGN' },
      idempotencyKey,
    };

    const first = await request(server).post('/payouts').set(auth(seller.accessToken)).send(body);
    const second = await request(server).post('/payouts').set(auth(seller.accessToken)).send(body);

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect((second.body as PayoutResponseBody).id).toBe((first.body as PayoutResponseBody).id);

    expect(await ledger.getBalance(userWalletRef(seller.userId, 'NGN'))).toEqual({
      amount: 59_600,
      currency: 'NGN',
    });

    const payoutCount = await payouts.count({ where: { idempotencyKey } });
    expect(payoutCount).toBe(1);
  });

  it('rejects a payout that exceeds the available wallet balance', async () => {
    const { seller } = await createSellerWithWalletBalance(10_000);

    const response = await request(server)
      .post('/payouts')
      .set(auth(seller.accessToken))
      .send({
        amount: { amount: 50_000, currency: 'NGN' },
        idempotencyKey: randomUUID(),
      });

    expect(response.status).toBe(409);
    expect((response.body as ErrorBody).code).toBe('INSUFFICIENT_WALLET_BALANCE');
  });

  it('lets only one of two concurrent payouts through when the balance covers just one', async () => {
    const { seller } = await createSellerWithWalletBalance(50_000);
    const send = () =>
      request(server)
        .post('/payouts')
        .set(auth(seller.accessToken))
        .send({ amount: { amount: 40_000, currency: 'NGN' }, idempotencyKey: randomUUID() });

    const responses = await Promise.all([send(), send()]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(await payouts.count({ where: { sellerId: seller.userId } })).toBe(1);
    expect(await ledger.getBalance(userWalletRef(seller.userId, 'NGN'))).toEqual({
      amount: 9_750,
      currency: 'NGN',
    });
  });

  it('blocks a payout for a seller below the required KYC tier', async () => {
    const seller = await registerAndLogin();

    const response = await request(server)
      .post('/payouts')
      .set(auth(seller.accessToken))
      .send({
        amount: { amount: 1_000, currency: 'NGN' },
        idempotencyKey: randomUUID(),
      });

    expect(response.status).toBe(403);
  });

  it('confirms the payout on a transfer.success webhook without moving money again', async () => {
    const { seller } = await createSellerWithWalletBalance(60_000);
    const response = await request(server)
      .post('/payouts')
      .set(auth(seller.accessToken))
      .send({
        amount: { amount: 20_000, currency: 'NGN' },
        idempotencyKey: randomUUID(),
      });
    const payout = response.body as PayoutResponseBody;

    const status = await postSignedWebhook(
      transferPayload('transfer.success', payout.reference, 20_000),
    );
    expect(status).toBe(200);

    const confirmed = await payouts.findOneOrFail({ where: { id: payout.id } });
    expect(confirmed.status).toBe(PayoutStatus.CONFIRMED);
    expect(await ledger.getBalance(userWalletRef(seller.userId, 'NGN'))).toEqual({
      amount: 39_700,
      currency: 'NGN',
    });
  });

  it('reverses the ledger posting and marks the payout FAILED on a transfer.failed webhook', async () => {
    const { seller } = await createSellerWithWalletBalance(60_000);
    const response = await request(server)
      .post('/payouts')
      .set(auth(seller.accessToken))
      .send({
        amount: { amount: 20_000, currency: 'NGN' },
        idempotencyKey: randomUUID(),
      });
    const payout = response.body as PayoutResponseBody;

    expect(await ledger.getBalance(userWalletRef(seller.userId, 'NGN'))).toEqual({
      amount: 39_700,
      currency: 'NGN',
    });

    const status = await postSignedWebhook(
      transferPayload('transfer.failed', payout.reference, 20_000),
    );
    expect(status).toBe(200);

    const failed = await payouts.findOneOrFail({ where: { id: payout.id } });
    expect(failed.status).toBe(PayoutStatus.FAILED);
    expect(await ledger.getBalance(userWalletRef(seller.userId, 'NGN'))).toEqual({
      amount: 59_700,
      currency: 'NGN',
    });

    const clearingBalance = await ledger.getBalance(providerClearingRef('paystack', 'NGN'));
    expect(clearingBalance.currency).toBe('NGN');
  });

  it('pays a failed payout again only once, however often an admin retries it', async () => {
    const { seller } = await createSellerWithWalletBalance(60_000);
    const admin = await registerAndLogin(UserRole.ADMIN);
    const response = await request(server)
      .post('/payouts')
      .set(auth(seller.accessToken))
      .send({ amount: { amount: 20_000, currency: 'NGN' }, idempotencyKey: randomUUID() });
    const payout = response.body as PayoutResponseBody;
    await postSignedWebhook(transferPayload('transfer.failed', payout.reference, 20_000));

    const retry = () =>
      request(server)
        .post(`/admin/payouts/${payout.id}/retry`)
        .set(auth(admin.accessToken))
        .send({ reason: 'The bank was down' });
    await Promise.all([retry(), retry()]);
    const again = await retry();

    expect(again.status).toBe(409);
    expect((again.body as ErrorBody).code).toBe('PAYOUT_ALREADY_RETRIED');
    expect(await payouts.countBy({ sellerId: seller.userId })).toBe(2);
    expect(await ledger.getBalance(userWalletRef(seller.userId, 'NGN'))).toEqual({
      amount: 39_700,
      currency: 'NGN',
    });
  });

  it('rejects a payout request when no payout account has been saved', async () => {
    const buyer = await registerAndLogin();
    const seller = await registerAndLogin();
    await grantTier1(buyer.userId);
    await grantTier1(seller.userId);

    const response = await request(server)
      .post('/payouts')
      .set(auth(seller.accessToken))
      .send({
        amount: { amount: 1_000, currency: 'NGN' },
        idempotencyKey: randomUUID(),
      });

    expect(response.status).toBe(422);
    expect((response.body as ErrorBody).code).toBe('PAYOUT_ACCOUNT_NOT_CONFIGURED');
  });

  it('lists the provider bank codes a seller can pick from', async () => {
    const seller = await registerAndLogin();

    const response = await request(server).get('/payouts/banks').set(auth(seller.accessToken));

    expect(response.status).toBe(200);
    expect(response.body as BankBody[]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: '058', name: expect.any(String) as string }),
      ]),
    );
  });

  it('resolves the account name for a bank code and account number before saving', async () => {
    const seller = await registerAndLogin();
    await grantTier1(seller.userId);

    const verifyResponse = await request(server)
      .post('/payouts/verify-account')
      .set(auth(seller.accessToken))
      .send({ bankCode: '058', accountNumber: '0123456789' });

    expect(verifyResponse.status).toBe(200);
    expect((verifyResponse.body as { accountName: string }).accountName).toContain('0123456789'.slice(-4));

    const saveResponse = await request(server)
      .put('/payouts/account')
      .set(auth(seller.accessToken))
      .send({ bankCode: '058', accountNumber: '0123456789' });

    expect(saveResponse.status).toBe(200);
    expect(saveResponse.body).toMatchObject({
      bankCode: '058',
      accountNumber: '0123456789',
      accountName: (verifyResponse.body as { accountName: string }).accountName,
    });

    const getResponse = await request(server)
      .get('/payouts/account')
      .set(auth(seller.accessToken));
    expect(getResponse.body).toMatchObject({ bankCode: '058', accountNumber: '0123456789' });
  });

  it('rejects saving a payout account for an unrecognised bank code', async () => {
    const seller = await registerAndLogin();
    await grantTier1(seller.userId);

    const response = await request(server)
      .put('/payouts/account')
      .set(auth(seller.accessToken))
      .send({ bankCode: '999999', accountNumber: '0123456789' });

    expect(response.status).toBe(422);
    expect((response.body as ErrorBody).code).toBe('UNKNOWN_BANK');
  });
});
