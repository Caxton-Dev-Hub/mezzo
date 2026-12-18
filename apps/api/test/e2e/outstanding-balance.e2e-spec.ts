import type { Server } from 'node:http';
import { randomUUID, createHmac } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { Repository } from 'typeorm';
import type { WalletBalancesResponse } from '@mezzo/shared-types';
import { AppModule } from '../../src/app.module';
import { EscrowRole } from '../../src/escrow/escrow/entities/escrow-role.enum';
import { User } from '../../src/platform/database/entities/user.entity';
import { EvidenceItem } from '../../src/escrow/database/entities/evidence-item.entity';
import { EvidencePhase } from '../../src/escrow/evidence/entities/evidence-phase.enum';
import { KycTier } from '../../src/platform/identity/kyc/entities/kyc-tier.enum';
import {
  OutstandingBalance,
  OutstandingBalanceReason,
} from '../../src/charge/database/entities/outstanding-balance.entity';
import { FakePaystackProvider } from '../../src/platform/payments/providers/fake-paystack.provider';
import { RedisService } from '../../src/platform/redis/redis.service';

const PAYSTACK_SECRET = 'test-paystack-secret-key';

interface AuthTokensBody {
  accessToken: string;
  user: { id: string };
}

interface Party {
  userId: string;
  accessToken: string;
}

describe('Outstanding balance collection (e2e)', () => {
  let app: INestApplication;
  let server: Server;
  let users: Repository<User>;
  let evidenceItems: Repository<EvidenceItem>;
  let outstandingBalances: Repository<OutstandingBalance>;
  let redis: RedisService;
  let paymentProvider: FakePaystackProvider;
  let counter = 0;

  const password = 'super-secret-password';

  function unique(prefix: string): string {
    counter += 1;
    return `${prefix}-${Date.now()}-${counter}`;
  }

  function auth(token: string): { Authorization: string } {
    return { Authorization: `Bearer ${token}` };
  }

  async function registerAndLogin(): Promise<Party> {
    const email = `${unique('debt-user')}@example.com`;
    await request(server).post('/auth/register').send({ email, password });
    await users.update({ email }, { emailVerifiedAt: new Date(), kycTier: KycTier.TIER_1 });
    const response = await request(server).post('/auth/login').send({ email, password });
    const body = response.body as AuthTokensBody;
    return { userId: body.user.id, accessToken: body.accessToken };
  }

  async function postChargeSuccess(reference: string, amount: number): Promise<void> {
    const rawBody = JSON.stringify({
      event: 'charge.success',
      data: { id: unique('evt-debt'), reference, amount, currency: 'NGN', status: 'success' },
    });
    const response = await request(server)
      .post('/payments/webhook/paystack')
      .set('Content-Type', 'application/json')
      .set('x-paystack-signature', createHmac('sha512', PAYSTACK_SECRET).update(rawBody).digest('hex'))
      .send(rawBody);
    expect(response.status).toBeLessThan(300);
  }

  async function topUp(party: Party, amount: number): Promise<void> {
    const response = await request(server)
      .post('/wallet/fund')
      .set(auth(party.accessToken))
      .send({ amountKobo: amount });
    expect(response.status).toBe(201);
    await postChargeSuccess((response.body as { reference: string }).reference, amount);
  }

  async function owe(party: Party, amount: number): Promise<OutstandingBalance> {
    return outstandingBalances.save(
      outstandingBalances.create({
        userId: party.userId,
        amount: String(amount),
        currency: 'NGN',
        reason: OutstandingBalanceReason.REPLACEMENT_CHARGE,
        rentalId: null,
        clearedAt: null,
      }),
    );
  }

  async function available(party: Party): Promise<number> {
    const response = await request(server).get('/wallet').set(auth(party.accessToken));
    return (response.body as WalletBalancesResponse).available.amount;
  }

  async function isCleared(balance: OutstandingBalance): Promise<boolean> {
    const row = await outstandingBalances.findOneByOrFail({ id: balance.id });
    return row.clearedAt !== null;
  }

  async function fundAgreedEscrow(buyer: Party, amount: number): Promise<void> {
    const seller = await registerAndLogin();
    const draft = await request(server)
      .post('/escrows')
      .set(auth(buyer.accessToken))
      .send({
        inspectionWindowHours: 48,
        deliveryMethod: 'courier',
        itemDescription: 'A vintage camera',
        price: { amount, currency: 'NGN' },
        role: EscrowRole.BUYER,
      });
    const escrowId = (draft.body as { id: string }).id;
    await evidenceItems.save(
      evidenceItems.create({
        escrowId,
        uploaderId: buyer.userId,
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
    const invite = await request(server).post(`/escrows/${escrowId}/invite`).set(auth(buyer.accessToken));
    await request(server)
      .post(`/invites/${(invite.body as { token: string }).token}/accept`)
      .set(auth(seller.accessToken));
    await request(server).post(`/escrows/${escrowId}/accept-terms`).set(auth(buyer.accessToken));
    await request(server).post(`/escrows/${escrowId}/accept-terms`).set(auth(seller.accessToken));

    const intent = await request(server)
      .post(`/payments/escrows/${escrowId}/fund`)
      .set(auth(buyer.accessToken));
    await postChargeSuccess((intent.body as { reference: string }).reference, amount);

    const escrow = await request(server).get(`/escrows/${escrowId}`).set(auth(buyer.accessToken));
    expect((escrow.body as { state: string }).state).toBe('FUNDED');
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    await app.init();
    server = app.getHttpServer() as Server;
    users = app.get<Repository<User>>(getRepositoryToken(User));
    evidenceItems = app.get<Repository<EvidenceItem>>(getRepositoryToken(EvidenceItem));
    outstandingBalances = app.get<Repository<OutstandingBalance>>(getRepositoryToken(OutstandingBalance));
    redis = app.get(RedisService);
    paymentProvider = app.get(FakePaystackProvider);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await redis.flushdb();
    paymentProvider.reset();
  });

  it('collects a debt from the wallet top-up that covers it', async () => {
    const customer = await registerAndLogin();
    const debt = await owe(customer, 15_000);

    await topUp(customer, 50_000);

    expect(await isCleared(debt)).toBe(true);
    expect(await available(customer)).toBe(35_000);
  });

  it('credits a top-up net of the processing fee and collects debt only from what is left', async () => {
    paymentProvider.seedDepositFee(700);
    const covered = await registerAndLogin();
    const short = await registerAndLogin();
    const debt = await owe(short, 50_000);

    await topUp(covered, 50_000);
    await topUp(short, 50_000);

    expect(await available(covered)).toBe(49_300);
    expect(await available(short)).toBe(49_300);
    expect(await isCleared(debt)).toBe(false);
  });

  it('collects debts oldest first and stops at the first one the wallet cannot cover', async () => {
    const customer = await registerAndLogin();
    const older = await owe(customer, 20_000);
    const larger = await owe(customer, 60_000);

    await topUp(customer, 50_000);

    expect(await isCleared(older)).toBe(true);
    expect(await isCleared(larger)).toBe(false);
    expect(await available(customer)).toBe(30_000);
  });

  it('leaves debts and the wallet alone when the customer pays for an escrow', async () => {
    const customer = await registerAndLogin();
    await topUp(customer, 40_000);
    const debt = await owe(customer, 15_000);

    await fundAgreedEscrow(customer, 100_000);

    expect(await isCleared(debt)).toBe(false);
    expect(await available(customer)).toBe(40_000);
  });
});
