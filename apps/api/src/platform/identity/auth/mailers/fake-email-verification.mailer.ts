import { Injectable, Logger } from '@nestjs/common';
import {
  EmailVerificationEmail,
  EmailVerificationMailer,
} from './email-verification-mailer.interface';

@Injectable()
export class FakeEmailVerificationMailer implements EmailVerificationMailer {
  private readonly logger = new Logger(FakeEmailVerificationMailer.name);
  
  readonly name = 'FAKE';
  readonly sent: EmailVerificationEmail[] = [];

  send(email: EmailVerificationEmail): Promise<void> {
    this.sent.push(email);
    console.log('\n' + '='.repeat(60));
    console.log(`📧 EMAIL VERIFICATION CODE FOR ${email.recipientEmail}:`);
    console.log(`\n   ${email.code}\n`);
    console.log('='.repeat(60) + '\n');
    this.logger.warn(`📧 EMAIL VERIFICATION CODE: ${email.code} (for ${email.recipientEmail})`);
    return Promise.resolve();
  }
}
