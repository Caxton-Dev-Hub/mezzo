import {
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpStatus,
} from '@nestjs/common';
import { DomainError } from '../../platform/common/errors/domain-error';

export class RentalNotFoundError extends NotFoundException {
  constructor(rentalId: string) {
    super(`Rental ${rentalId} not found`);
  }
}

export class PowerbankNotAvailableError extends BadRequestException {
  constructor(powerbankId: string) {
    super(`Powerbank ${powerbankId} is not available for rental`);
  }
}

export class CustomerRecordRequiredError extends DomainError {
  readonly code = 'CUSTOMER_RECORD_REQUIRED';
  readonly statusCode = HttpStatus.FORBIDDEN;

  constructor() {
    super('Staff must take the customer’s photo and address before their first rental');
  }
}

export class OutstandingBalanceExistsError extends BadRequestException {
  constructor() {
    super('Cannot rent with outstanding balance. Please fund your wallet to clear existing charges');
  }
}

export class LateRentalExistsError extends DomainError {
  readonly code = 'LATE_RENTAL_EXISTS';
  readonly statusCode = HttpStatus.CONFLICT;

  constructor() {
    super('Return the late powerbank from the earlier rental before renting another one');
  }
}

export class RentalNotActiveError extends BadRequestException {
  constructor(rentalId: string) {
    super(`Rental ${rentalId} is not in an active state`);
  }
}

export class ReplacementChargeNotFoundError extends NotFoundException {
  constructor(rentalId: string) {
    super(`No replacement charge found for rental ${rentalId}`);
  }
}

export class CustomerNotFoundError extends NotFoundException {
  constructor(email: string) {
    super(`Customer with email ${email} not found`);
  }
}

export class PhoneNotVerifiedError extends ForbiddenException {
  constructor() {
    super('Phone number must be verified before renting a powerbank');
  }
}

export class InsufficientWalletBalanceError extends BadRequestException {
  constructor() {
    super('Insufficient wallet balance for this rental. Top up your wallet and try again');
  }
}

export class CheckoutNotPermittedError extends ForbiddenException {
  constructor() {
    super('You can only start rentals for your own account');
  }
}

export class ShopAccessDeniedError extends ForbiddenException {
  constructor() {
    super('You do not have access to this shop');
  }
}

export class PowerbankShopMismatchError extends BadRequestException {
  constructor(powerbankId: string) {
    super(`Powerbank ${powerbankId} does not belong to the selected shop`);
  }
}

export class RentalNotUnreturnedError extends BadRequestException {
  constructor(rentalId: string) {
    super(`Rental ${rentalId} must be marked unreturned before charging a replacement`);
  }
}

export class ReplacementAlreadyChargedError extends ConflictException {
  constructor(rentalId: string) {
    super(`A replacement charge already exists for rental ${rentalId}`);
  }
}

export class ReplacementAlreadyReversedError extends ConflictException {
  constructor(rentalId: string) {
    super(`The replacement charge for rental ${rentalId} has already been reversed`);
  }
}
