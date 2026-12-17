import type { Server } from 'node:http';
import type { NextFunction, Request, Response } from 'express';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { FUND_WALLET_MAX_KOBO, FUND_WALLET_MIN_KOBO } from '@mezzo/shared-types';
import { WalletController } from './wallet.controller';
import { WalletService } from './wallet.service';
import { UserRole } from '../identity/users/entities/user-role.enum';

describe('WalletController POST /wallet/fund', () => {
  let app: INestApplication;
  const initiateFunding = jest.fn();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [WalletController],
      providers: [{ provide: WalletService, useValue: { initiateFunding } }],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use((req: Request & { user?: unknown }, _res: Response, next: NextFunction) => {
      req.user = { id: 'user-1', role: UserRole.USER };
      next();
    });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    initiateFunding.mockReset();
  });

  const fund = (body: unknown) =>
    request(app.getHttpServer() as Server)
      .post('/wallet/fund')
      .send(body as object);

  it('starts funding for an amount within the limits', async () => {
    initiateFunding.mockResolvedValue({ authorizationUrl: 'https://pay.example/abc', reference: 'ref-1' });

    const response = await fund({ amountKobo: FUND_WALLET_MIN_KOBO });

    expect(response.status).toBe(201);
    expect(initiateFunding).toHaveBeenCalledWith('user-1', FUND_WALLET_MIN_KOBO);
  });

  it.each([
    ['below the minimum', { amountKobo: FUND_WALLET_MIN_KOBO - 1 }],
    ['above the maximum', { amountKobo: FUND_WALLET_MAX_KOBO + 1 }],
    ['not a whole number of kobo', { amountKobo: 15_000.5 }],
    ['missing', {}],
  ])('rejects an amount %s with a 400 before reaching the service', async (_case, body) => {
    const response = await fund(body);

    expect(response.status).toBe(400);
    expect(initiateFunding).not.toHaveBeenCalled();
  });
});
