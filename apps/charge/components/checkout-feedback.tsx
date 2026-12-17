'use client';

import { useState } from 'react';
import { Alert } from './ui/alert';
import { Button, ButtonLink } from './ui/button';
import { LazyAddFundsModal, LazyPhoneVerificationModal } from './lazy';
import { CHECKOUT_PROBLEM_COPY } from '@/lib/checkout-errors';
import type { CheckoutFailure } from '@/hooks/use-checkout';

interface CheckoutFeedbackProps {
  failure: CheckoutFailure | null;
  onRetry: () => void;
}

export function CheckoutFeedback({ failure, onRetry }: CheckoutFeedbackProps) {
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [fundsOpen, setFundsOpen] = useState(false);

  if (!failure) {
    return null;
  }

  const { problem, message, completed, requested } = failure;
  const partial =
    completed > 0 ? `${completed} of ${requested} rentals started before this one failed. ` : '';
  const body = problem === 'OTHER' ? message : CHECKOUT_PROBLEM_COPY[problem];

  const action =
    problem === 'PHONE_NOT_VERIFIED' ? (
      <Button size="sm" onClick={() => setPhoneOpen(true)}>
        Verify phone
      </Button>
    ) : problem === 'ID_NOT_VERIFIED' ? (
      <ButtonLink size="sm" href="/verify">
        Go to verification
      </ButtonLink>
    ) : problem === 'OUTSTANDING_BALANCE' || problem === 'INSUFFICIENT_FUNDS' ? (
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
