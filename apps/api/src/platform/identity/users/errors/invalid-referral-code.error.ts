import { DomainError } from '../../../common/errors/domain-error';

export class InvalidReferralCodeError extends DomainError {
  readonly code = 'INVALID_REFERRAL_CODE';
  readonly statusCode = 400;

  constructor() {
    super('That referral code does not exist');
  }
}
