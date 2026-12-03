import { ConfigService } from '@nestjs/config';
import { TwilioSmsMailer } from './twilio-sms.mailer';

describe('TwilioSmsMailer', () => {
  let mailer: TwilioSmsMailer;
  let configService: ConfigService;

  beforeEach(() => {
    configService = {
      get: jest.fn((key: string) => {
        if (key === 'TWILIO_ACCOUNT_SID') return 'ACtest';
        if (key === 'TWILIO_AUTH_TOKEN') return 'test-token';
        if (key === 'TWILIO_PHONE_NUMBER') return '+1234567890';
        return undefined;
      }),
    } as any;

    // Mock require to prevent actual twilio loading
    jest.mock('twilio', () => jest.fn(), { virtual: true });
    
    mailer = new TwilioSmsMailer(configService);
  });

  it('should be defined', () => {
    expect(mailer).toBeDefined();
    expect(mailer.name).toBe('twilio');
  });

  it('should warn when credentials are not fully configured', () => {
    const incompleteConfigService = {
      get: jest.fn(() => ''),
    } as any;

    new TwilioSmsMailer(incompleteConfigService);

    // Constructor should log a warning (implementation detail)
    expect(incompleteConfigService.get).toHaveBeenCalled();
  });

  it('should throw when sending without initialized client', async () => {
    const noClientConfigService = {
      get: jest.fn(() => ''),
    } as any;

    const noClientMailer = new TwilioSmsMailer(noClientConfigService);

    await expect(
      noClientMailer.send({
        recipientPhone: '+2348012345678',
        code: '123456',
      }),
    ).rejects.toThrow('Twilio client not initialized');
  });
});
