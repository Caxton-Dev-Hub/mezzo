import { Injectable, Logger } from '@nestjs/common';
import {
  PhoneVerificationSms,
  PhoneVerificationMailer,
} from './phone-verification-mailer.interface';

@Injectable()
export class FakeSmsMailer implements PhoneVerificationMailer {
  private readonly logger = new Logger(FakeSmsMailer.name);
  
  readonly name = 'FAKE';
  readonly sent: PhoneVerificationSms[] = [];

  send(sms: PhoneVerificationSms): Promise<void> {
    this.sent.push(sms);
    console.log('\n' + '='.repeat(60));
    console.log(`📱 PHONE VERIFICATION CODE FOR ${sms.recipientPhone}:`);
    console.log(`\n   ${sms.code}\n`);
    console.log('='.repeat(60) + '\n');
    this.logger.warn(`📱 PHONE VERIFICATION CODE: ${sms.code} (for ${sms.recipientPhone})`);
    return Promise.resolve();
  }
}
