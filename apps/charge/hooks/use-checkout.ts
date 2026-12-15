'use client';

import { useCallback, useRef, useState } from 'react';
import { checkout, type PowerbankDto, type RentalResponse } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { classifyCheckoutError, type CheckoutProblem } from '@/lib/checkout-errors';
import { errorMessage } from '@/lib/utils';
import { useInvalidateRentalData } from './queries';

export interface CheckoutFailure {
  problem: CheckoutProblem;
  message: string;
  completed: number;
  requested: number;
}

type Unit = Pick<PowerbankDto, 'id' | 'shopId'>;

export function useCheckout(onComplete: (rentals: RentalResponse[]) => void) {
  const { user } = useAuth();
  const invalidate = useInvalidateRentalData();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<CheckoutFailure | null>(null);
  const lastUnits = useRef<Unit[]>([]);

  const rent = useCallback(
    async (units: Unit[]) => {
      if (!user || units.length === 0) {
        return;
      }
      lastUnits.current = units;
      setPending(true);
      setFailure(null);
      const rentals: RentalResponse[] = [];
      try {
        for (const unit of units) {
          const { rental } = await checkout({
            powerbankId: unit.id,
            shopId: unit.shopId,
            customerEmail: user.email,
          });
          rentals.push(rental);
        }
        await invalidate();
        onComplete(rentals);
      } catch (error) {
        if (rentals.length > 0) {
          await invalidate();
        }
        lastUnits.current = units.slice(rentals.length);
        setFailure({
          problem: classifyCheckoutError(error),
          message: errorMessage(error, 'Could not start the rental.'),
          completed: rentals.length,
          requested: units.length,
        });
      } finally {
        setPending(false);
      }
    },
    [user, invalidate, onComplete],
  );

  const retry = useCallback(() => rent(lastUnits.current), [rent]);
  const clearFailure = useCallback(() => setFailure(null), []);

  return { rent, retry, pending, failure, clearFailure };
}
