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
        return undefined;
      }),
    } as any;

    mailer = new TermiiSmsMailer(configService);
  });

  it('should be defined', () => {
    expect(mailer).toBeDefined();
    expect(mailer.name).toBe('termii');
  });

  it('should warn when API key is not configured', () => {
    const warnConfigService = {
      get: jest.fn(() => ''),
    } as any;

    // Constructor logs a warning when API key is missing
    new TermiiSmsMailer(warnConfigService);

    expect(warnConfigService.get).toHaveBeenCalled();
  });

  it('should throw when sending without API key', async () => {
    const noKeyConfigService = {
      get: jest.fn(() => ''),
    } as any;

    const noKeyMailer = new TermiiSmsMailer(noKeyConfigService);

    await expect(
      noKeyMailer.send({
        recipientPhone: '+2348012345678',
        code: '123456',
      }),
    ).rejects.toThrow('Termii API key not configured');
  });
});
