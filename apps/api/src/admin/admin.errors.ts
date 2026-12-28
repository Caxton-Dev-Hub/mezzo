import { HttpStatus } from '@nestjs/common';
import { DomainError } from '../platform/common/errors/domain-error';

export class InsufficientAdminWalletError extends DomainError {
  readonly code = 'INSUFFICIENT_ADMIN_WALLET';
  readonly statusCode = HttpStatus.CONFLICT;

  constructor(available: number, requested: number) {
    super('Your wallet does not have enough to cover this credit. Add money to it and try again', {
      available,
      requested,
    });
  }
}

export class SelfCreditNotAllowedError extends DomainError {
  readonly code = 'SELF_CREDIT_NOT_ALLOWED';
  readonly statusCode = HttpStatus.BAD_REQUEST;

  constructor() {
    super('You cannot credit your own wallet');
  }
}
