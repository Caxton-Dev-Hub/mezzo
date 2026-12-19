import { ApiError } from './api-client';

export type CheckoutProblem =
  | 'PHONE_NOT_VERIFIED'
  | 'CUSTOMER_RECORD_REQUIRED'
  | 'OUTSTANDING_BALANCE'
  | 'INSUFFICIENT_FUNDS'
  | 'UNAVAILABLE'
  | 'RATE_LIMITED'
  | 'OTHER';

export function classifyCheckoutError(error: unknown): CheckoutProblem {
  if (!(error instanceof ApiError)) {
    return 'OTHER';
  }
  const message = error.message.toLowerCase();
  if (error.code === 'PHONE_NOT_VERIFIED' || message.includes('phone number must be verified')) {
    return 'PHONE_NOT_VERIFIED';
  }
  if (error.code === 'CUSTOMER_RECORD_REQUIRED') {
    return 'CUSTOMER_RECORD_REQUIRED';
  }
  if (message.includes('outstanding balance')) {
    return 'OUTSTANDING_BALANCE';
  }
  if (message.includes('insufficient')) {
    return 'INSUFFICIENT_FUNDS';
  }
  if (message.includes('not available')) {
    return 'UNAVAILABLE';
  }
  if (error.status === 429) {
    return 'RATE_LIMITED';
  }
  return 'OTHER';
}

export const CHECKOUT_PROBLEM_COPY: Record<Exclude<CheckoutProblem, 'OTHER'>, string> = {
  PHONE_NOT_VERIFIED: 'Verify your phone number to start renting.',
  CUSTOMER_RECORD_REQUIRED:
    'Head to any Mezzo Charge shop to complete your verification. After that you can rent on your own.',
  OUTSTANDING_BALANCE: 'You have an unpaid balance from a previous rental. Top up your wallet to clear it.',
  INSUFFICIENT_FUNDS: 'Your wallet balance is too low for this rental. Top up and try again.',
  UNAVAILABLE: 'That powerbank was just taken. Pick another one.',
  RATE_LIMITED: 'Too many rental attempts. Wait a minute and try again.',
};
