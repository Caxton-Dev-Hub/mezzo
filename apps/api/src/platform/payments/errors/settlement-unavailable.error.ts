import { DomainError } from '../../common/errors/domain-error';

export class SettlementUnavailableError extends DomainError {
  readonly code = 'SETTLEMENT_UNAVAILABLE';
  readonly statusCode = 503;

  constructor() {
    super('The settled amount for this deposit could not be confirmed yet');
  }
}
