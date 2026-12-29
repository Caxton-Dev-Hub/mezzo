import { DomainError } from '../../common/errors/domain-error';

export class StaffPayoutNotAllowedError extends DomainError {
  readonly code = 'STAFF_PAYOUT_NOT_ALLOWED';
  readonly statusCode = 403;

  constructor() {
    super('A staff wallet holds the float for cash top-ups and cannot be withdrawn');
  }
}
