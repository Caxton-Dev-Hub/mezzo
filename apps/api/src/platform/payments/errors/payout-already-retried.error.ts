import { DomainError } from '../../common/errors/domain-error';

export class PayoutAlreadyRetriedError extends DomainError {
  readonly code = 'PAYOUT_ALREADY_RETRIED';
  readonly statusCode = 409;

  constructor() {
    super('This payout was already retried. If the retry failed too, retry that one instead');
  }
}
