import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  PhoneVerificationMailer,
  PhoneVerificationSms,
} from './phone-verification-mailer.interface';

/**
 * Termii SMS provider for Nigeria
 * https://termii.com
 * 
 * Setup:
 * 1. Sign up at https://termii.com
 * 2. Get your API key from dashboard
 * 3. Configure sender ID (must be registered/approved)
 * 4. Add credits to your account
 */
@Injectable()
export class TermiiSmsMailer implements PhoneVerificationMailer {
  readonly name = 'termii';
  private readonly logger = new Logger(TermiiSmsMailer.name);
  private readonly apiKey: string;
  private readonly senderId: string;
  private readonly apiUrl = 'https://api.ng.termii.com/api/sms/send';

  constructor(private readonly configService: ConfigService) {
    this.apiKey = this.configService.get<string>('TERMII_API_KEY') || '';
    this.senderId = this.configService.get<string>('TERMII_SENDER_ID') || 'Mezzo';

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
      to: this.normalizePhoneNumber(sms.recipientPhone),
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

  /**
   * Normalize phone number to international format
   * Termii expects: 234xxxxxxxxxx (without +)
   */
  private normalizePhoneNumber(phone: string): string {
    // Remove all non-digit characters
    let normalized = phone.replace(/\D/g, '');

    // If starts with 0, replace with 234 (Nigeria country code)
    if (normalized.startsWith('0')) {
      normalized = '234' + normalized.substring(1);
    }

    // If doesn't start with country code, assume Nigeria
    if (!normalized.startsWith('234')) {
      normalized = '234' + normalized;
    }

    return normalized;
  }

  /**
   * Mask phone number for logging (security)
   */
  private maskPhone(phone: string): string {
    if (phone.length < 4) return '****';
    return phone.substring(0, 4) + '****' + phone.substring(phone.length - 2);
  }
}
