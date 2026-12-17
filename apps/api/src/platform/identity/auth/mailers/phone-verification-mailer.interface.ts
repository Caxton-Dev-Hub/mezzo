export interface PhoneVerificationSms {
  recipientPhone: string;
  code: string;
}

export interface PhoneVerificationMailer {
  readonly name: string;
  send(sms: PhoneVerificationSms): Promise<void>;
}

export const PHONE_VERIFICATION_MAILER = Symbol('PHONE_VERIFICATION_MAILER');
