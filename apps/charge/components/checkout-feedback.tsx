'use client';

import { useState } from 'react';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { LazyAddFundsModal, LazyPhoneVerificationModal } from './lazy';
import { useAuth } from '@/lib/auth';
import { CHECKOUT_PROBLEM_COPY } from '@/lib/checkout-errors';
import type { CheckoutFailure } from '@/hooks/use-checkout';

interface CheckoutFeedbackProps {
  failure: CheckoutFailure | null;
  onRetry: () => void;
}

export function CheckoutFeedback({ failure, onRetry }: CheckoutFeedbackProps) {
  const [phoneOpen, setPhoneOpen] = useState(false);
  const { user } = useAuth();
  const canAddFunds = user?.role !== 'STAFF';
  const [fundsOpen, setFundsOpen] = useState(false);

  if (!failure) {
    return null;
  }

  const { problem, message, completed, requested } = failure;
  const partial =
    completed > 0 ? `${completed} of ${requested} rentals started before this one failed. ` : '';
  const needsFunds = problem === 'OUTSTANDING_BALANCE' || problem === 'INSUFFICIENT_FUNDS';
  const body =
    problem === 'OTHER'
      ? message
      : needsFunds && !canAddFunds
        ? 'Your wallet balance is too low. Ask an admin to credit your wallet.'
        : CHECKOUT_PROBLEM_COPY[problem];

  const action =
    problem === 'PHONE_NOT_VERIFIED' ? (
      <Button size="sm" onClick={() => setPhoneOpen(true)}>
        Verify phone
      </Button>
    ) : needsFunds && canAddFunds ? (
      <Button size="sm" onClick={() => setFundsOpen(true)}>
        Add funds
      </Button>
    ) : problem === 'RATE_LIMITED' || problem === 'OTHER' ? (
      <Button size="sm" variant="secondary" onClick={onRetry}>
        Try again
      </Button>
    ) : null;

  return (
    <>
      <Alert
        tone={problem === 'OTHER' ? 'danger' : 'warning'}
        title={problem === 'OTHER' ? 'Rental not started' : 'One more step'}
        action={action}
      >
        {partial}
        {body}
      </Alert>
      {phoneOpen ? (
        <LazyPhoneVerificationModal
          open
          onClose={() => setPhoneOpen(false)}
          onVerified={() => {
            setPhoneOpen(false);
            onRetry();
          }}
        />
      ) : null}
      {fundsOpen ? <LazyAddFundsModal open onClose={() => setFundsOpen(false)} /> : null}
    </>
  );
}
