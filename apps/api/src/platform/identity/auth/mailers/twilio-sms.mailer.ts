import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  PhoneVerificationMailer,
  PhoneVerificationSms,
} from './phone-verification-mailer.interface';

/**
 * Twilio SMS provider (International)
 * https://www.twilio.com
 * 
 * Setup:
 * 1. Sign up at https://www.twilio.com
 * 2. Get Account SID and Auth Token from console
 * 3. Buy a phone number or use test credentials
 * 4. Add environment variables
 * 
 * Note: Requires 'twilio' package
 * npm install twilio
 */
@Injectable()
export class TwilioSmsMailer implements PhoneVerificationMailer {
  readonly name = 'twilio';
  private readonly logger = new Logger(TwilioSmsMailer.name);
  private readonly accountSid: string;
  private readonly authToken: string;
  private readonly fromPhone: string;
  private twilioClient: any;

  constructor(private readonly configService: ConfigService) {
    this.accountSid = this.configService.get<string>('TWILIO_ACCOUNT_SID') || '';
    this.authToken = this.configService.get<string>('TWILIO_AUTH_TOKEN') || '';
    this.fromPhone = this.configService.get<string>('TWILIO_PHONE_NUMBER') || '';

    if (!this.accountSid || !this.authToken || !this.fromPhone) {
      this.logger.warn(
        'Twilio credentials not fully configured. SMS sending will fail in production.',
      );
    } else {
      try {
        // Lazy load twilio to avoid import errors if not installed
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const twilio = require('twilio');
        this.twilioClient = twilio(this.accountSid, this.authToken);
      } catch {
        this.logger.error('Twilio package not installed. Run: npm install twilio');
      }
    }
  }

  async send(sms: PhoneVerificationSms): Promise<void> {
    if (!this.twilioClient) {
      throw new Error('Twilio client not initialized. Check credentials and package installation.');
    }

    const message = `Your Mezzo verification code is: ${sms.code}\n\nThis code is valid for 15 minutes.\n\nDo not share this code with anyone.`;

    try {
      const result = await this.twilioClient.messages.create({
        body: message,
        from: this.fromPhone,
        to: this.normalizePhoneNumber(sms.recipientPhone),
      });

      this.logger.log(`SMS sent successfully to ${this.maskPhone(sms.recipientPhone)}`, {
        messageSid: result.sid,
        status: result.status,
      });
    } catch (error) {
      this.logger.error('Error sending SMS via Twilio', error);
      throw error;
    }
  }

  /**
   * Normalize phone number to E.164 format
   * Twilio expects: +234xxxxxxxxxx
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

    // Add + prefix for E.164 format
    return '+' + normalized;
  }

  /**
   * Mask phone number for logging (security)
   */
  private maskPhone(phone: string): string {
    if (phone.length < 4) return '****';
    return phone.substring(0, 4) + '****' + phone.substring(phone.length - 2);
  }
}
