import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaystackHttpProvider } from './paystack-http.provider';
import { SettlementUnavailableError } from '../errors/settlement-unavailable.error';
import { TransferRejectedError } from '../errors/transfer-rejected.error';
import { callArg, callArgs } from '../../../../test/support/mock-calls';

const BASE_URL = 'https://api.paystack.test';
const SECRET_KEY = 'sk_test_123';
const WEB_APP_URL = 'https://app.mezzo.test';

function buildProvider(): PaystackHttpProvider {
  const configService = {
    getOrThrow: jest.fn().mockImplementation((key: string) => {
      if (key === 'PAYSTACK_SECRET_KEY') {
        return SECRET_KEY;
      }
      if (key === 'PAYSTACK_BASE_URL') {
        return BASE_URL;
      }
      if (key === 'WEB_APP_URL') {
        return WEB_APP_URL;
      }
      throw new Error(`Unexpected config key ${key}`);
    }),
  } as unknown as ConfigService;

  return new PaystackHttpProvider(configService);
}

function okResponse(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    statusText: 'OK',
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
  } as unknown as Response;
}

function errorResponse(status = 502): Response {
  return {
    ok: false,
    status,
    statusText: 'Bad Gateway',
    json: () => Promise.resolve({}),
    text: () => Promise.resolve('{"message":"upstream failure"}'),
  } as unknown as Response;
}

const fetchMock = jest.fn();

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('PaystackHttpProvider.initializeTransaction', () => {
  const input = {
    email: 'buyer@example.com',
    amountKobo: 100_000,
    currency: 'NGN' as const,
    reference: 'ref-1',
    escrowId: 'escrow-1',
    metadata: { escrowId: 'escrow-1' },
  };

  it('sends the amount in minor units with the caller reference', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({ status: true, data: { authorization_url: 'https://pay/checkout', reference: 'ref-1' } }),
    );

    await provider.initializeTransaction(input);

    const [url, init] = callArgs(fetchMock)[0] as [string, { body: string }];
    expect(url).toBe(`${BASE_URL}/transaction/initialize`);
    expect(JSON.parse(init.body)).toEqual({
      email: 'buyer@example.com',
      amount: 100_000,
      currency: 'NGN',
      reference: 'ref-1',
      callback_url: `${WEB_APP_URL}/escrow/escrow-1/fund`,
      metadata: { escrowId: 'escrow-1' },
    });
  });

  it('authenticates with the configured secret key', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({ status: true, data: { authorization_url: 'https://pay/checkout', reference: 'ref-1' } }),
    );

    await provider.initializeTransaction(input);

    expect(callArg<{ headers: Record<string, string> }>(fetchMock, 0, 1).headers).toEqual({
      Authorization: `Bearer ${SECRET_KEY}`,
      'Content-Type': 'application/json',
    });
  });

  it('returns the checkout url the buyer must visit', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({ status: true, data: { authorization_url: 'https://pay/checkout', reference: 'ref-1' } }),
    );

    await expect(provider.initializeTransaction(input)).resolves.toEqual({
      authorizationUrl: 'https://pay/checkout',
      reference: 'ref-1',
    });
  });

  it('surfaces an upstream failure as a service unavailable error', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(errorResponse());

    await expect(provider.initializeTransaction(input)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('does not leak the upstream body to the caller', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(errorResponse());

    const error = (await provider
      .initializeTransaction(input)
      .catch((caught: Error) => caught)) as Error;

    expect(error.message).toBe('Paystack transaction initialization failed');
    expect(error.message).not.toContain('upstream failure');
  });
});

describe('PaystackHttpProvider.listTransactions', () => {
  const window = {
    from: new Date('2026-01-01T00:00:00.000Z'),
    to: new Date('2026-02-01T00:00:00.000Z'),
  };

  it('queries the window as iso timestamps', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(okResponse({ status: true, data: [] }));

    await provider.listTransactions(window);

    const url = callArg<string>(fetchMock, 0, 0);
    expect(url).toContain('from=2026-01-01T00%3A00%3A00.000Z');
    expect(url).toContain('to=2026-02-01T00%3A00%3A00.000Z');
  });

  it('maps a successful charge into the provider transaction shape', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({
        status: true,
        data: [
          {
            reference: 'ref-1',
            amount: 100_000,
            currency: 'NGN',
            status: 'success',
            paid_at: '2026-01-15T00:00:00.000Z',
          },
        ],
      }),
    );

    await expect(provider.listTransactions(window)).resolves.toEqual([
      {
        reference: 'ref-1',
        amountKobo: 100_000,
        currency: 'NGN',
        status: 'success',
        paidAt: new Date('2026-01-15T00:00:00.000Z'),
      },
    ]);
  });

  it('preserves an abandoned checkout as its own status', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({
        status: true,
        data: [
          { reference: 'ref-1', amount: 1, currency: 'NGN', status: 'abandoned', paid_at: null },
        ],
      }),
    );

    const [transaction] = await provider.listTransactions(window);

    expect(transaction.status).toBe('abandoned');
    expect(transaction.paidAt).toBeNull();
  });

  it('treats any unrecognised upstream status as failed', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({
        status: true,
        data: [
          { reference: 'ref-1', amount: 1, currency: 'NGN', status: 'reversed', paid_at: null },
        ],
      }),
    );

    const [transaction] = await provider.listTransactions(window);

    expect(transaction.status).toBe('failed');
  });

  it('surfaces an upstream failure as a service unavailable error', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(errorResponse());

    await expect(provider.listTransactions(window)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});

describe('PaystackHttpProvider.initiateTransfer', () => {
  const input = {
    amountKobo: 50_000,
    currency: 'NGN' as const,
    reference: 'payout-ref',
    accountNumber: '0123456789',
    bankCode: '058',
    reason: 'Mezzo seller payout',
  };

  function mockHappyPath(): void {
    fetchMock
      .mockResolvedValueOnce(okResponse({ status: true, data: { recipient_code: 'RCP_1' } }))
      .mockResolvedValueOnce(
        okResponse({ status: true, data: { transfer_code: 'TRF_1', reference: 'payout-ref' } }),
      );
  }

  it('registers the bank account as a recipient first', async () => {
    const provider = buildProvider();
    mockHappyPath();

    await provider.initiateTransfer(input);

    const [url, init] = callArgs(fetchMock)[0] as [string, { body: string }];
    expect(url).toBe(`${BASE_URL}/transferrecipient`);
    expect(JSON.parse(init.body)).toEqual({
      type: 'nuban',
      name: 'payout-ref',
      account_number: '0123456789',
      bank_code: '058',
      currency: 'NGN',
    });
  });

  it('transfers to the recipient code it just created', async () => {
    const provider = buildProvider();
    mockHappyPath();

    await provider.initiateTransfer(input);

    const [url, init] = callArgs(fetchMock)[1] as [string, { body: string }];
    expect(url).toBe(`${BASE_URL}/transfer`);
    expect(JSON.parse(init.body)).toEqual({
      source: 'balance',
      amount: 50_000,
      recipient: 'RCP_1',
      reference: 'payout-ref',
      reason: 'Mezzo seller payout',
    });
  });

  it('returns the transfer code for later reconciliation', async () => {
    const provider = buildProvider();
    mockHappyPath();

    await expect(provider.initiateTransfer(input)).resolves.toEqual({
      transferCode: 'TRF_1',
      reference: 'payout-ref',
    });
  });

  it('refuses a transfer Paystack accepted but parked for OTP confirmation', async () => {
    const provider = buildProvider();
    fetchMock
      .mockResolvedValueOnce(okResponse({ status: true, data: { recipient_code: 'RCP_1' } }))
      .mockResolvedValueOnce(
        okResponse({
          status: true,
          data: { transfer_code: 'TRF_1', reference: 'payout-ref', status: 'otp' },
        }),
      );

    await expect(provider.initiateTransfer(input)).rejects.toBeInstanceOf(TransferRejectedError);
  });

  it('reports a 4xx answer to the transfer as a definite rejection', async () => {
    const provider = buildProvider();
    fetchMock
      .mockResolvedValueOnce(okResponse({ status: true, data: { recipient_code: 'RCP_1' } }))
      .mockResolvedValueOnce(errorResponse(400));

    await expect(provider.initiateTransfer(input)).rejects.toBeInstanceOf(TransferRejectedError);
  });

  it('does not treat a rate limit as a rejection', async () => {
    const provider = buildProvider();
    fetchMock
      .mockResolvedValueOnce(okResponse({ status: true, data: { recipient_code: 'RCP_1' } }))
      .mockResolvedValueOnce(errorResponse(429));

    await expect(provider.initiateTransfer(input)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('does not attempt the transfer when the recipient cannot be created', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValueOnce(errorResponse());

    await expect(provider.initiateTransfer(input)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('surfaces a failure of the transfer itself', async () => {
    const provider = buildProvider();
    fetchMock
      .mockResolvedValueOnce(okResponse({ status: true, data: { recipient_code: 'RCP_1' } }))
      .mockResolvedValueOnce(errorResponse());

    await expect(provider.initiateTransfer(input)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});

describe('PaystackHttpProvider.listBanks', () => {
  it('returns the bank list for NGN', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({
        status: true,
        data: [
          { code: '058', name: 'GTBank' },
          { code: '011', name: 'First Bank of Nigeria' },
        ],
      }),
    );

    await expect(provider.listBanks()).resolves.toEqual([
      { code: '058', name: 'GTBank' },
      { code: '011', name: 'First Bank of Nigeria' },
    ]);

    const url = callArg<string>(fetchMock, 0, 0);
    expect(url).toBe(`${BASE_URL}/bank?currency=NGN`);
  });

  it('surfaces an upstream failure as a service unavailable error', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(errorResponse());

    await expect(provider.listBanks()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

describe('PaystackHttpProvider.resolveAccount', () => {
  const input = { accountNumber: '0123456789', bankCode: '058' };

  it('resolves the account holder name for a bank code and account number', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({
        status: true,
        message: 'ok',
        data: { account_number: '0123456789', account_name: 'Jane Doe' },
      }),
    );

    await expect(provider.resolveAccount(input)).resolves.toEqual({ accountName: 'Jane Doe' });

    const url = callArg<string>(fetchMock, 0, 0);
    expect(url).toBe(`${BASE_URL}/bank/resolve?account_number=0123456789&bank_code=058`);
  });

  it('treats a false status as an unresolved account', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({ status: false, message: 'Could not resolve account name', data: null }),
    );

    await expect(provider.resolveAccount(input)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('surfaces an upstream http failure as a service unavailable error', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(errorResponse());

    await expect(provider.resolveAccount(input)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});

describe('PaystackHttpProvider.getBalance', () => {
  it('returns the minor-unit balance for the requested currency', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({
        status: true,
        data: [
          { currency: 'USD', balance: 100_000 },
          { currency: 'NGN', balance: 4_230_000 },
        ],
      }),
    );

    await expect(provider.getBalance('NGN')).resolves.toEqual({
      amountKobo: 4_230_000,
      currency: 'NGN',
    });

    expect(callArg<string>(fetchMock, 0, 0)).toBe(`${BASE_URL}/balance`);
  });

  it('rejects when the account holds no wallet in the requested currency', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({ status: true, data: [{ currency: 'USD', balance: 1 }] }),
    );

    await expect(provider.getBalance('NGN')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('surfaces an upstream http failure as a service unavailable error', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(errorResponse());

    await expect(provider.getBalance('NGN')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

describe('PaystackHttpProvider.getTransferStatus', () => {
  it('verifies the transfer by its reference', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(okResponse({ status: true, data: { status: 'success' } }));

    await expect(provider.getTransferStatus('payout-ref')).resolves.toBe('success');
    expect(callArgs(fetchMock)[0][0]).toBe(`${BASE_URL}/transfer/verify/payout-ref`);
  });

  it('reports a transfer Paystack has never seen as not found', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(errorResponse(404));

    await expect(provider.getTransferStatus('payout-ref')).resolves.toBe('not_found');
  });

  it.each(['failed', 'reversed', 'abandoned', 'otp'])('maps %s to failed', async (status) => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(okResponse({ status: true, data: { status } }));

    await expect(provider.getTransferStatus('payout-ref')).resolves.toBe('failed');
  });

  it.each(['pending', 'processing', 'queued'])('maps %s to pending', async (status) => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(okResponse({ status: true, data: { status } }));

    await expect(provider.getTransferStatus('payout-ref')).resolves.toBe('pending');
  });

  it('throws rather than guessing when the lookup itself fails', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(errorResponse(502));

    await expect(provider.getTransferStatus('payout-ref')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});

describe('PaystackHttpProvider.getSettledAmount', () => {
  const lookup = { transactionId: '7', reference: 'ref-1' };
  const data = { reference: 'ref-1', status: 'success', currency: 'NGN', amount: 100_000 };

  it('takes the fee off the verified amount', async () => {
    fetchMock.mockResolvedValue(okResponse({ status: true, data: { ...data, fees: 1_500 } }));

    await expect(buildProvider().getSettledAmount(lookup)).resolves.toEqual({
      reference: 'ref-1',
      amountKobo: 98_500,
      currency: 'NGN',
    });
    expect(callArg<string>(fetchMock, 0, 0)).toBe(`${BASE_URL}/transaction/verify/ref-1`);
  });

  it('refuses to guess when the fee is missing', async () => {
    fetchMock.mockResolvedValue(okResponse({ status: true, data: { ...data, fees: null } }));

    await expect(buildProvider().getSettledAmount(lookup)).rejects.toBeInstanceOf(
      SettlementUnavailableError,
    );
  });
});
