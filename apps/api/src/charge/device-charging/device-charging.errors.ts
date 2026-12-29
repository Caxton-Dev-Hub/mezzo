import { HttpStatus } from '@nestjs/common';
import { DomainError } from '../../platform/common/errors/domain-error';

export class DeviceChargingPriceChangedError extends DomainError {
  readonly code = 'DEVICE_CHARGING_PRICE_CHANGED';
  readonly statusCode = HttpStatus.CONFLICT;

  constructor(currentAmount: number) {
    super('The price has just changed. Check the new price and pay again', { currentAmount });
  }
}

export class DeviceChargingInsufficientBalanceError extends DomainError {
  readonly code = 'DEVICE_CHARGING_INSUFFICIENT_BALANCE';
  readonly statusCode = HttpStatus.CONFLICT;

  constructor() {
    super('Your wallet balance is too low for this payment');
  }
}

export class DeviceChargingRequestReusedError extends DomainError {
  readonly code = 'DEVICE_CHARGING_REQUEST_REUSED';
  readonly statusCode = HttpStatus.CONFLICT;

  constructor() {
    super('This request was already used for a different charging payment');
  }
}
