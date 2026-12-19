import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { toTermiiPhoneNumber } from '../../../common/termii-phone-number';
import {
  PhoneVerificationMailer,
  PhoneVerificationSms,
} from './phone-verification-mailer.interface';

@Injectable()
export class TermiiSmsMailer implements PhoneVerificationMailer {
  readonly name = 'termii';
  private readonly logger = new Logger(TermiiSmsMailer.name);
  private readonly apiKey: string;
  private readonly senderId: string;
  private readonly apiUrl: string;

  constructor(private readonly configService: ConfigService) {
    this.apiKey = this.configService.get<string>('TERMII_API_KEY') || '';
    this.senderId = this.configService.get<string>('TERMII_SENDER_ID') || 'Mezzo';
    this.apiUrl = `${this.configService.get<string>('TERMII_BASE_URL')}/api/sms/send`;

    if (!this.apiKey) {
      this.logger.warn(
        'TERMII_API_KEY not configured. SMS sending will fail in production.',
      );
    }
  }

  async send(sms: PhoneVerificationSms): Promise<void> {
    if (!this.apiKey) {
      throw new Error('Termii API key not configured');
    }

    const message = `Your Mezzo verification code is: ${sms.code}\n\nThis code is valid for 15 minutes.\n\nDo not share this code with anyone.`;

    const payload = {
      to: toTermiiPhoneNumber(sms.recipientPhone),
      from: this.senderId,
      sms: message,
      type: 'plain',
      channel: 'generic',
      api_key: this.apiKey,
    };

    try {
      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as {
        message?: string;
        message_id?: string;
      };

      if (!response.ok) {
        this.logger.error('Termii SMS sending failed', {
          status: response.status,
          data,
        });
        throw new Error(`Failed to send SMS: ${data.message || 'Unknown error'}`);
      }

      this.logger.log(`SMS sent successfully to ${this.maskPhone(sms.recipientPhone)}`, {
        messageId: data.message_id,
      });
    } catch (error) {
      this.logger.error('Error sending SMS via Termii', error);
      throw error;
    }
  }

  private maskPhone(phone: string): string {
    if (phone.length < 4) return '****';
    return phone.substring(0, 4) + '****' + phone.substring(phone.length - 2);
  }
}
