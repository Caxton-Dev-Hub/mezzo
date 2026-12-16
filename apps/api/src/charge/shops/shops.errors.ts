import { HttpStatus } from '@nestjs/common';
import { DomainError } from '../../platform/common/errors/domain-error';

export class ShopNotFoundError extends DomainError {
  readonly code = 'SHOP_NOT_FOUND';
  readonly statusCode = HttpStatus.NOT_FOUND;

  constructor(shopId?: string) {
    super(shopId ? `Shop with id ${shopId} not found` : 'Shop not found');
  }
}

export class VerificationNotFoundError extends DomainError {
  readonly code = 'VERIFICATION_NOT_FOUND';
  readonly statusCode = HttpStatus.NOT_FOUND;

  constructor(verificationId?: string) {
    super(
      verificationId
        ? `Verification with id ${verificationId} not found`
        : 'Verification not found',
    );
  }
}

export class VerificationNotPendingError extends DomainError {
  readonly code = 'VERIFICATION_NOT_PENDING';
  readonly statusCode = HttpStatus.CONFLICT;

  constructor() {
    super('Verification is not in PENDING status and cannot be reviewed');
  }
}

export class VerificationAlreadyExistsError extends DomainError {
  readonly code = 'VERIFICATION_ALREADY_EXISTS';
  readonly statusCode = HttpStatus.CONFLICT;

  constructor() {
    super('User already has a PENDING or APPROVED verification submission');
  }
}

export class StaffNotAssignedError extends DomainError {
  readonly code = 'STAFF_NOT_ASSIGNED';
  readonly statusCode = HttpStatus.FORBIDDEN;

  constructor(userId?: string, shopId?: string) {
    super(
      userId && shopId
        ? `Staff user ${userId} is not assigned to shop ${shopId}`
        : 'Staff user is not assigned to the specified shop',
    );
  }
}

export class StaffRoleRequiredError extends DomainError {
  readonly code = 'STAFF_ROLE_REQUIRED';
  readonly statusCode = HttpStatus.BAD_REQUEST;

  constructor() {
    super('Only verified users with the STAFF role can be assigned to a shop');
  }
}

export class InvalidVerificationPhotoKeyError extends DomainError {
  readonly code = 'INVALID_VERIFICATION_PHOTO_KEY';
  readonly statusCode = HttpStatus.BAD_REQUEST;

  constructor() {
    super('The ID photo must be uploaded through the verification upload endpoint');
  }
}
