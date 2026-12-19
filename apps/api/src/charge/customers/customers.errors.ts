import { HttpStatus } from '@nestjs/common';
import { DomainError } from '../../platform/common/errors/domain-error';

export class CustomerAccessDeniedError extends DomainError {
  readonly code = 'CUSTOMER_ACCESS_DENIED';
  readonly statusCode = HttpStatus.FORBIDDEN;

  constructor() {
    super('You must be assigned to a shop to view customer records');
  }
}

export class CustomerPhotoRequiredError extends DomainError {
  readonly code = 'CUSTOMER_PHOTO_REQUIRED';
  readonly statusCode = HttpStatus.BAD_REQUEST;

  constructor() {
    super('Take a photo of the customer before saving');
  }
}

export class InvalidCustomerPhotoKeyError extends DomainError {
  readonly code = 'INVALID_CUSTOMER_PHOTO_KEY';
  readonly statusCode = HttpStatus.BAD_REQUEST;

  constructor() {
    super('The photo must be uploaded through the customer photo upload endpoint');
  }
}

export class CustomerPhotoRejectedError extends DomainError {
  readonly code = 'CUSTOMER_PHOTO_REJECTED';
  readonly statusCode = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor() {
    super('The photo must be a JPEG, PNG or WebP image smaller than 10 MB');
  }
}
