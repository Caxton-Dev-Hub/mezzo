import { describe, expect, it } from 'vitest';
import { ApiError } from '../lib/api-client';
import { classifyCheckoutError } from '../lib/checkout-errors';

describe('classifyCheckoutError', () => {
  it.each([
    [new ApiError(403, 'Forbidden', 'PHONE_NOT_VERIFIED'), 'PHONE_NOT_VERIFIED'],
    [new ApiError(403, 'Your phone number must be verified before renting'), 'PHONE_NOT_VERIFIED'],
    [new ApiError(403, 'Staff must take your photo', 'CUSTOMER_RECORD_REQUIRED'), 'CUSTOMER_RECORD_REQUIRED'],
    [new ApiError(409, 'Return the late powerbank', 'LATE_RENTAL_EXISTS'), 'LATE_RENTAL'],
    [new ApiError(400, 'Customer has an outstanding balance'), 'OUTSTANDING_BALANCE'],
    [new ApiError(400, 'Insufficient funds'), 'INSUFFICIENT_FUNDS'],
    [new ApiError(409, 'Powerbank is not available'), 'UNAVAILABLE'],
    [new ApiError(429, 'Too Many Requests'), 'RATE_LIMITED'],
    [new ApiError(500, 'Internal error'), 'OTHER'],
  ])('classifies %s', (error, expected) => {
    expect(classifyCheckoutError(error)).toBe(expected);
  });

  it('treats non-API errors as other', () => {
    expect(classifyCheckoutError(new Error('boom'))).toBe('OTHER');
    expect(classifyCheckoutError('boom')).toBe('OTHER');
  });
});
