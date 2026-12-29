import { DomainError } from '../../../common/errors/domain-error';

export class PhoneAlreadyInUseError extends DomainError {
  readonly code = 'PHONE_ALREADY_IN_USE';
  readonly statusCode = 409;

  constructor() {
    super('This phone number is already verified on another account. Use a different number');
  }
}
