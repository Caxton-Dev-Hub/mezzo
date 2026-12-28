import { HttpStatus } from '@nestjs/common';
import { DomainError } from '../../platform/common/errors/domain-error';

export class CashTopupShopAccessDeniedError extends DomainError {
  readonly code = 'CASH_TOPUP_SHOP_ACCESS_DENIED';
  readonly statusCode = HttpStatus.FORBIDDEN;

  constructor() {
    super('You can only take cash at a shop you are assigned to');
  }
}

export class CashTopupRecipientNotAllowedError extends DomainError {
  readonly code = 'CASH_TOPUP_RECIPIENT_NOT_ALLOWED';
  readonly statusCode = HttpStatus.FORBIDDEN;

  constructor() {
    super('Cash can only be added to an active customer account');
  }
}

export class StaffFloatExceededError extends DomainError {
  readonly code = 'STAFF_FLOAT_EXCEEDED';
  readonly statusCode = HttpStatus.CONFLICT;

  constructor(availableAmount: number) {
    super('Your wallet does not have enough to cover this top-up. Ask an admin to credit it', {
      availableAmount,
    });
  }
}

export class CashHandoverExceedsHeldError extends DomainError {
  readonly code = 'CASH_HANDOVER_EXCEEDS_HELD';
  readonly statusCode = HttpStatus.CONFLICT;

  constructor(heldAmount: number) {
    super('The handover is more than the cash this staff member holds', { heldAmount });
  }
}

export class CashRequestReusedError extends DomainError {
  readonly code = 'CASH_REQUEST_REUSED';
  readonly statusCode = HttpStatus.CONFLICT;

  constructor() {
    super('This request was already used for a different cash entry');
  }
}
