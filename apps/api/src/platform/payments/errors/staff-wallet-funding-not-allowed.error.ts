import { DomainError } from '../../common/errors/domain-error';

export class StaffWalletFundingNotAllowedError extends DomainError {
  readonly code = 'STAFF_WALLET_FUNDING_NOT_ALLOWED';
  readonly statusCode = 403;

  constructor() {
    super('Only an admin can credit a staff wallet');
  }
}
