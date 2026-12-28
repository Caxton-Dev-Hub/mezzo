'use client';

import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CASH_TOPUP_MIN_KOBO, type CashTopupDto } from '@mezzo/shared-types';
import { Banknote } from 'lucide-react';
import { StaffCashHistory } from './staff-cash-history';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Card, CardBody, CardHeader } from './ui/card';
import { Field, Input, Select } from './ui/field';
import { Modal } from './ui/modal';
import { Skeleton } from './ui/skeleton';
import { toast } from './ui/toast';
import { UserSearchInput } from './user-search-input';
import { queryKeys, useCustomerByEmail, useShops } from '@/hooks/queries';
import { getOwnStaffCash, recordCashTopup } from '@/lib/api-client';
import { formatKobo, parseNairaToKobo } from '@/lib/money';
import { errorMessage } from '@/lib/utils';

export function StaffCashPanel() {
  const queryClient = useQueryClient();
  const shops = useShops();
  const cash = useQuery({ queryKey: queryKeys.ownStaffCash, queryFn: getOwnStaffCash });
  const [chosenShopId, setChosenShopId] = useState('');
  const [email, setEmail] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<CashTopupDto | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);
  const { customerId, notFound } = useCustomerByEmail(email);

  const shopId = chosenShopId || (shops.data?.length === 1 ? shops.data[0].id : '');
  const hasNoShop = shops.data?.length === 0;
  const available = cash.data?.available.amount ?? 0;

  const mutation = useMutation({
    mutationFn: recordCashTopup,
    onSuccess: async (topup) => {
      idempotencyKeyRef.current = null;
      setConfirming(null);
      setEmail('');
      setAmount('');
      toast.success(
        `${formatKobo(topup.amount.amount)} added. Customer's balance: ${formatKobo(topup.customerBalance.amount)}`,
      );
      await Promise.all(
        [queryKeys.staffCash, queryKeys.wallet, queryKeys.walletActivity].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });

  const changeEntry = (apply: () => void) => {
    apply();
    idempotencyKeyRef.current = null;
    setError(null);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const kobo = parseNairaToKobo(amount);
    if (!shopId) {
      setError('Choose the shop you are in.');
    } else if (!customerId) {
      setError('Choose a customer from the list.');
    } else if (kobo === null || kobo < CASH_TOPUP_MIN_KOBO) {
      setError(`Enter at least ${formatKobo(CASH_TOPUP_MIN_KOBO)}.`);
    } else if (kobo > available) {
      setError(`Your wallet only covers ${formatKobo(available)} of top-ups. Ask an admin to credit it.`);
    } else {
      idempotencyKeyRef.current ??= crypto.randomUUID();
      mutation.reset();
      setConfirming({
        customerId,
        shopId,
        amount: { amount: kobo, currency: 'NGN' },
        idempotencyKey: idempotencyKeyRef.current,
      });
    }
  };

  if (cash.isError) {
    return (
      <Alert
        tone="danger"
        title="Could not load your cash record"
        action={
          <Button size="sm" variant="secondary" onClick={() => void cash.refetch()}>
            Retry
          </Button>
        }
      >
        {errorMessage(cash.error, 'Try again in a moment.')}
      </Alert>
    );
  }

  return (
    <div className="max-w-3xl animate-fade-in space-y-6">
      <Card>
        <dl className="divide-y divide-line-soft sm:grid sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {[
            { label: 'Cash you hold', amount: cash.data?.held.amount },
            { label: 'Left in wallet to sell', amount: cash.data?.available.amount },
            { label: 'You owe in total', amount: cash.data?.owed.amount },
          ].map(({ label, amount: value }) => (
            <div key={label} className="flex items-center justify-between gap-4 px-5 py-3 sm:block sm:py-4">
              <dt className="text-sm text-fog">{label}</dt>
              <dd className="font-display text-xl tabular sm:mt-1 sm:text-2xl">
                {value === undefined ? <Skeleton className="h-7 w-24" /> : formatKobo(value)}
              </dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card>
        <CardHeader title="Cash top-up" description="Take the cash first. The amount moves from your wallet to the customer's." />
        <CardBody>
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            {hasNoShop ? (
              <Alert tone="warning" title="You are not assigned to a shop">
                Ask an admin to assign you to one before taking cash.
              </Alert>
            ) : null}
            {cash.data && available === 0 ? (
              <Alert tone="warning" title="You cannot take cash right now">
                Ask an admin to credit your wallet first.
              </Alert>
            ) : null}
            {error ? <Alert tone="danger">{error}</Alert> : null}
            <Field label="Shop" htmlFor="cash-shop">
              <Select
                id="cash-shop"
                value={shopId}
                onChange={(event) => changeEntry(() => setChosenShopId(event.target.value))}
              >
                <option value="">Choose a shop</option>
                {shops.data?.map((shop) => (
                  <option key={shop.id} value={shop.id}>
                    {shop.name} · {shop.location}
                  </option>
                ))}
              </Select>
            </Field>
            <UserSearchInput
              id="cash-customer"
              value={email}
              onChange={(value) => changeEntry(() => setEmail(value))}
              error={notFound ? 'No customer with that email. They need to create an account first.' : undefined}
            />
            <Field label="Cash received (₦)" htmlFor="cash-amount">
              <Input
                id="cash-amount"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                value={amount}
                onChange={(event) => changeEntry(() => setAmount(event.target.value))}
              />
            </Field>
            <Button type="submit" size="lg" className="w-full" disabled={available === 0 || hasNoShop}>
              Continue
            </Button>
          </form>
        </CardBody>
      </Card>

      {cash.data ? <StaffCashHistory topups={cash.data.topups} handovers={cash.data.handovers} /> : null}

      {confirming ? (
        <Modal
          open
          onClose={() => setConfirming(null)}
          dismissible={!mutation.isPending}
          icon={<Banknote className="h-5 w-5" />}
          title={`Add ${formatKobo(confirming.amount.amount)}?`}
          description={email}
          footer={
            <>
              <Button variant="secondary" onClick={() => setConfirming(null)} disabled={mutation.isPending}>
                Cancel
              </Button>
              <Button onClick={() => mutation.mutate(confirming)} loading={mutation.isPending}>
                I have the cash, add it
              </Button>
            </>
          }
        >
          <p className="text-sm text-fog">
            This leaves your wallet, and you owe the cash until you hand it over. You cannot undo it, and the customer gets an email
            and, if their phone is verified, a text.
          </p>
          {mutation.error ? (
            <Alert tone="danger" className="mt-4">
              {errorMessage(mutation.error, 'Could not add the cash. Try again.')}
            </Alert>
          ) : null}
        </Modal>
      ) : null}
    </div>
  );
}
