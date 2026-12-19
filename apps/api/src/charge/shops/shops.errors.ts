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

export class ShopHasOpenRentalsError extends DomainError {
  readonly code = 'SHOP_HAS_OPEN_RENTALS';
  readonly statusCode = HttpStatus.CONFLICT;

  constructor(openRentals: number) {
    super(
      openRentals === 1
        ? '1 rental from this shop is still out. Check it in or mark it unreturned before deleting the shop.'
        : `${openRentals} rentals from this shop are still out. Check them in or mark them unreturned before deleting the shop.`,
    );
  }
}
