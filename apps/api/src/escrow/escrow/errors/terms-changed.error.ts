import { DomainError } from '../../../platform/common/errors/domain-error';

export class TermsChangedError extends DomainError {
  readonly code = 'TERMS_CHANGED';
  readonly statusCode = 409;

  constructor() {
    super('The terms changed after you opened them; review the latest terms and accept again');
  }
}
