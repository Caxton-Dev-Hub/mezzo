import { DomainError } from '../../common/errors/domain-error';

export class TransferRejectedError extends DomainError {
  readonly code = 'TRANSFER_REJECTED';
  readonly statusCode = 422;

  constructor() {
    super('The bank transfer was declined. The amount is back in your wallet.');
  }
}
