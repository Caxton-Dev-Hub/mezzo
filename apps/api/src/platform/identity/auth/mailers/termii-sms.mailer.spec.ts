import { ConfigService } from '@nestjs/config';
import { TermiiSmsMailer } from './termii-sms.mailer';

describe('TermiiSmsMailer', () => {
  let mailer: TermiiSmsMailer;
  let configService: ConfigService;

  beforeEach(() => {
    configService = {
      get: jest.fn((key: string) => {
        if (key === 'TERMII_API_KEY') return 'test-api-key';
        if (key === 'TERMII_SENDER_ID') return 'Mezzo';
        if (key === 'TERMII_BASE_URL') return 'https://v4.api.termii.com';
        return undefined;
      }),
    } as unknown as ConfigService;

    mailer = new TermiiSmsMailer(configService);
  });

  it('should be defined', () => {
    expect(mailer).toBeDefined();
    expect(mailer.name).toBe('termii');
  });

  it('sends the code through the configured Termii host', async () => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ message_id: '1' })));

    await mailer.send({ recipientPhone: '08012345678', code: '123456' });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://v4.api.termii.com/api/sms/send');
    expect(JSON.parse(init?.body as string)).toMatchObject({ to: '2348012345678', from: 'Mezzo' });
    fetchMock.mockRestore();
  });

  it('should warn when API key is not configured', () => {
    const get = jest.fn(() => '');
    const warnConfigService = { get } as unknown as ConfigService;

    new TermiiSmsMailer(warnConfigService);

    expect(get).toHaveBeenCalled();
  });

  it('should throw when sending without API key', async () => {
    const noKeyConfigService = {
      get: jest.fn(() => ''),
    } as unknown as ConfigService;

    const noKeyMailer = new TermiiSmsMailer(noKeyConfigService);

    await expect(
      noKeyMailer.send({
        recipientPhone: '+2348012345678',
        code: '123456',
      }),
    ).rejects.toThrow('Termii API key not configured');
  });
});
