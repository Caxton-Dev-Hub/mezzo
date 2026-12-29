import { DomainError } from '../common/errors/domain-error';

export class UploadTooLargeError extends DomainError {
  readonly code = 'UPLOAD_TOO_LARGE';
  readonly statusCode = 413;

  constructor(maxBytes: number) {
    super(`The file is too large. The limit is ${Math.floor(maxBytes / (1024 * 1024))} MB`);
  }
}
