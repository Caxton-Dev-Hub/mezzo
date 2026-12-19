import { ConfigService } from '@nestjs/config';
import { NotificationDeliveryRequest } from './notification-channel.interface';
import { TermiiSmsChannel } from './termii-sms.channel';

describe('TermiiSmsChannel', () => {
  const channel = new TermiiSmsChannel(
    new ConfigService({
      TERMII_API_KEY: 'test-api-key',
      TERMII_BASE_URL: 'https://v4.api.termii.com',
      TERMII_SENDER_ID: 'Mezzo',
    }),
  );
  const request = {
    eventType: 'ESCROW_FUNDED',
    escrowId: 'escrow-1',
    recipientPhone: '08012345678',
  } as unknown as NotificationDeliveryRequest;

  afterEach(() => jest.restoreAllMocks());

  it('sends to the configured host with the number in international format', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(new Response('{}'));

    await channel.send(request);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://v4.api.termii.com/api/sms/send');
    expect(JSON.parse(init?.body as string)).toMatchObject({ to: '2348012345678', from: 'Mezzo' });
  });

  it('fails the delivery when Termii rejects the message', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response('{}', { status: 401 }));

    await expect(channel.send(request)).rejects.toThrow('Termii delivery failed with status 401');
  });
});
