jest.mock('undici', () => {
  const actual = jest.requireActual<typeof import('undici')>('undici');
  return { ...actual, fetch: jest.fn() };
});

import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { fetch as mockedFetch, ProxyAgent } from 'undici';
import { FlutterwaveHttpProvider } from './flutterwave-http.provider';
import { SettlementUnavailableError } from '../errors/settlement-unavailable.error';
import { TransferRejectedError } from '../errors/transfer-rejected.error';
import { callArg, callArgs } from '../../../../test/support/mock-calls';

const BASE_URL = 'https://api.flutterwave.test/v3';
const SECRET_KEY = 'FLWSECK_TEST-abc123';

const fetchMock = mockedFetch as jest.Mock;

function buildProvider(options: { proxyUrl?: string } = {}): FlutterwaveHttpProvider {
  const configService = {
    getOrThrow: jest.fn().mockImplementation((key: string) => {
      if (key === 'FLUTTERWAVE_SECRET_KEY') {
        return SECRET_KEY;
      }
      if (key === 'FLUTTERWAVE_BASE_URL') {
        return BASE_URL;
      }
      throw new Error(`Unexpected config key ${key}`);
    }),
    get: jest.fn().mockImplementation((key: string) => {
      if (key === 'FLUTTERWAVE_PROXY_URL') {
        return options.proxyUrl;
      }
      return undefined;
    }),
  } as unknown as ConfigService;

  return new FlutterwaveHttpProvider(configService);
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

beforeEach(() => {
  fetchMock.mockReset();
  jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('FlutterwaveHttpProvider proxy routing', () => {
  it('does not set a dispatcher when no proxy is configured', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(okResponse({ status: 'success', data: [] }));

    await provider.listBanks();

    const init = callArg<{ dispatcher?: unknown }>(fetchMock, 0, 1);
    expect(init.dispatcher).toBeUndefined();
  });

  it('routes requests through a ProxyAgent when FLUTTERWAVE_PROXY_URL is configured', async () => {
    const provider = buildProvider({ proxyUrl: 'http://proxy.test:8080' });
    fetchMock.mockResolvedValue(okResponse({ status: 'success', data: [] }));

    await provider.listBanks();

    const init = callArg<{ dispatcher?: unknown }>(fetchMock, 0, 1);
    expect(init.dispatcher).toBeInstanceOf(ProxyAgent);
  });
});

describe('FlutterwaveHttpProvider.initiateTransfer', () => {
  const input = {
    amountKobo: 50_000,
    currency: 'NGN' as const,
    reference: 'payout-ref',
    accountNumber: '0123456789',
    bankCode: '058',
    reason: 'Mezzo seller payout',
  };

  it('sends the transfer with the amount converted to major units', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({ status: 'success', message: 'ok', data: { id: 1, reference: 'payout-ref' } }),
    );

    await provider.initiateTransfer(input);

    const [url, init] = callArgs(fetchMock)[0] as [string, { body: string }];
    expect(url).toBe(`${BASE_URL}/transfers`);
    expect(JSON.parse(init.body)).toEqual({
      account_bank: '058',
      account_number: '0123456789',
      amount: '500.00',
      currency: 'NGN',
      reference: 'payout-ref',
      narration: 'Mezzo seller payout',
    });
  });

  it('returns the transfer id and reference on success', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({ status: 'success', message: 'ok', data: { id: 42, reference: 'payout-ref' } }),
    );

    await expect(provider.initiateTransfer(input)).resolves.toEqual({
      transferCode: '42',
      reference: 'payout-ref',
    });
  });

  it('surfaces an upstream http failure as a service unavailable error', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(errorResponse());

    await expect(provider.initiateTransfer(input)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('treats a 200 response carrying an error status as a rejected transfer', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({ status: 'error', message: 'Insufficient balance', data: null }),
    );

    await expect(provider.initiateTransfer(input)).rejects.toBeInstanceOf(TransferRejectedError);
  });

  it('reports a 4xx answer as a definite rejection', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(errorResponse(400));

    await expect(provider.initiateTransfer(input)).rejects.toBeInstanceOf(TransferRejectedError);
  });

  it('does not leak the upstream error detail to the caller', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({ status: 'error', message: 'Insufficient balance', data: null }),
    );

    const error = (await provider
      .initiateTransfer(input)
      .catch((caught: Error) => caught)) as Error;

    expect(error).toBeInstanceOf(TransferRejectedError);
    expect(error.message).not.toContain('Insufficient balance');
  });
});

describe('FlutterwaveHttpProvider.listBanks', () => {
  it('returns the Nigerian bank list', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({
        status: 'success',
        data: [
          { id: 1, code: '058', name: 'GTBank' },
          { id: 2, code: '011', name: 'First Bank of Nigeria' },
        ],
      }),
    );

    await expect(provider.listBanks()).resolves.toEqual([
      { code: '058', name: 'GTBank' },
      { code: '011', name: 'First Bank of Nigeria' },
    ]);

    const url = callArg<string>(fetchMock, 0, 0);
    expect(url).toBe(`${BASE_URL}/banks/NG`);
  });

  it('surfaces an upstream failure as a service unavailable error', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(errorResponse());

    await expect(provider.listBanks()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

describe('FlutterwaveHttpProvider.resolveAccount', () => {
  const input = { accountNumber: '0123456789', bankCode: '058' };

  it('resolves the account holder name for a bank code and account number', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({
        status: 'success',
        message: 'ok',
        data: { account_number: '0123456789', account_name: 'Jane Doe' },
      }),
    );

    await expect(provider.resolveAccount(input)).resolves.toEqual({ accountName: 'Jane Doe' });

    const [url, init] = callArgs(fetchMock)[0] as [string, { body: string }];
    expect(url).toBe(`${BASE_URL}/accounts/resolve`);
    expect(JSON.parse(init.body)).toEqual({
      account_number: '0123456789',
      account_bank: '058',
    });
  });

  it('treats a 200 response carrying an error status as an unresolved account', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({ status: 'error', message: 'No account found', data: null }),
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

describe('FlutterwaveHttpProvider.getBalance', () => {
  it('converts the major-unit available balance into minor units', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({
        status: 'success',
        data: [
          { currency: 'USD', available_balance: 12.5 },
          { currency: 'NGN', available_balance: 9150.75 },
        ],
      }),
    );

    await expect(provider.getBalance('NGN')).resolves.toEqual({
      amountKobo: 915_075,
      currency: 'NGN',
    });

    expect(callArg<string>(fetchMock, 0, 0)).toBe(`${BASE_URL}/balances`);
  });

  it('rejects when the account holds no wallet in the requested currency', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({ status: 'success', data: [{ currency: 'USD', available_balance: 12.5 }] }),
    );

    await expect(provider.getBalance('NGN')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('surfaces an upstream http failure as a service unavailable error', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(errorResponse());

    await expect(provider.getBalance('NGN')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

describe('FlutterwaveHttpProvider.getTransferStatus', () => {
  it('looks the transfer up by its reference', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({ status: 'success', data: [{ reference: 'payout-ref', status: 'SUCCESSFUL' }] }),
    );

    await expect(provider.getTransferStatus('payout-ref')).resolves.toBe('success');
    expect(callArgs(fetchMock)[0][0]).toBe(`${BASE_URL}/transfers?reference=payout-ref`);
  });

  it('reports not found when no transfer carries the reference', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({ status: 'success', data: [{ reference: 'other-ref', status: 'SUCCESSFUL' }] }),
    );

    await expect(provider.getTransferStatus('payout-ref')).resolves.toBe('not_found');
  });

  it.each([
    ['FAILED', 'failed'],
    ['NEW', 'pending'],
    ['PENDING', 'pending'],
  ])('maps %s to %s', async (providerStatus, expected) => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(
      okResponse({ status: 'success', data: [{ reference: 'payout-ref', status: providerStatus }] }),
    );

    await expect(provider.getTransferStatus('payout-ref')).resolves.toBe(expected);
  });

  it('throws rather than guessing when the lookup itself fails', async () => {
    const provider = buildProvider();
    fetchMock.mockResolvedValue(errorResponse(502));

    await expect(provider.getTransferStatus('payout-ref')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});

describe('FlutterwaveHttpProvider.getSettledAmount', () => {
  const lookup = { transactionId: '1234', reference: 'ref-1' };

  function verified(overrides: Record<string, unknown> = {}) {
    return okResponse({
      status: 'success',
      data: {
        tx_ref: 'ref-1',
        status: 'successful',
        currency: 'NGN',
        amount: 1000,
        app_fee: 14,
        amount_settled: 986,
        ...overrides,
      },
    });
  }

  it('reports the settled amount of the verified transaction in kobo', async () => {
    fetchMock.mockResolvedValue(verified());

    await expect(buildProvider().getSettledAmount(lookup)).resolves.toEqual({
      reference: 'ref-1',
      amountKobo: 98_600,
      currency: 'NGN',
    });
    expect(callArg<string>(fetchMock, 0, 0)).toBe(`${BASE_URL}/transactions/1234/verify`);
  });

  it.each([{ amount_settled: null }, { amount_settled: undefined }, { status: 'pending' }])(
    'refuses to guess when verification returns %p',
    async (overrides) => {
      fetchMock.mockResolvedValue(verified(overrides));

      await expect(buildProvider().getSettledAmount(lookup)).rejects.toBeInstanceOf(
        SettlementUnavailableError,
      );
    },
  );

  it('raises when verification is unreachable', async () => {
    fetchMock.mockResolvedValue(errorResponse());

    await expect(buildProvider().getSettledAmount(lookup)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
