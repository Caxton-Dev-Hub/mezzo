'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { checkoutSchema, type CheckoutDto } from '@mezzo/shared-types';
import { BatteryCharging } from 'lucide-react';
import { CustomerRecordForm } from './customer-record-form';
import { CustomerIdentityCard } from './customer-identity-card';
import { UserSearchInput } from './user-search-input';
import { PowerbankSelector } from './powerbank-selector';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Card, CardBody, CardHeader } from './ui/card';
import { Field, Select } from './ui/field';
import { Modal } from './ui/modal';
import { Skeleton } from './ui/skeleton';
import { toast } from './ui/toast';
import { useCustomer, useCustomerByEmail, useInvalidateRentalData, useShops } from '@/hooks/queries';
import { checkout } from '@/lib/api-client';
import { classifyCheckoutError, type CheckoutProblem } from '@/lib/checkout-errors';
import { errorMessage, shortRef } from '@/lib/utils';

const STAFF_COPY: Partial<Record<CheckoutProblem, string>> = {
  PHONE_NOT_VERIFIED: 'The customer must verify their phone number in the app before renting.',
  CUSTOMER_RECORD_REQUIRED: "Take the customer's photo and address first.",
  LATE_RENTAL: 'The customer still has a late powerbank. Check it in before starting another rental.',
  OUTSTANDING_BALANCE: 'The customer has an unpaid balance and must top up their wallet first.',
  INSUFFICIENT_FUNDS: "The customer's wallet balance is too low for this rental.",
  UNAVAILABLE: 'That powerbank is no longer available. Choose another.',
};

export function StaffCheckoutForm() {
  const shops = useShops();
  const invalidate = useInvalidateRentalData();
  const {
    register,
    handleSubmit,
    reset,
    control,
    watch,
    formState: { errors },
  } = useForm<CheckoutDto>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: { shopId: '', powerbankId: '', customerEmail: '' },
  });

  const shopId = watch('shopId');
  const [recording, setRecording] = useState(false);
  const { customerId } = useCustomerByEmail(watch('customerEmail'));
  const customer = useCustomer(customerId);
  const needsRecord = customer.data?.record === null;

  const mutation = useMutation({
    mutationFn: checkout,
    onSuccess: async ({ rental }, variables) => {
      toast.success(`Rental #${shortRef(rental.id)} started for ${variables.customerEmail}`);
      reset({ shopId: variables.shopId, powerbankId: '', customerEmail: '' });
      await invalidate();
    },
  });

  const errorText = mutation.error
    ? (STAFF_COPY[classifyCheckoutError(mutation.error)] ?? errorMessage(mutation.error, 'Checkout failed'))
    : null;

  return (
    <Card>
      <CardHeader title="New rental" description="Confirm who the customer is, then hand over a powerbank." />
      <CardBody>
        <form onSubmit={(event) => void handleSubmit((data) => mutation.mutate(data))(event)} className="space-y-5" noValidate>
          {errorText ? <Alert tone="danger">{errorText}</Alert> : null}

          <Field label="Shop" htmlFor="shopId" error={errors.shopId?.message}>
            <Select id="shopId" disabled={shops.isLoading} {...register('shopId')}>
              <option value="">{shops.isLoading ? 'Loading shops…' : 'Choose a shop'}</option>
              {shops.data?.map((shop) => (
                <option key={shop.id} value={shop.id}>
                  {shop.name} · {shop.location}
                </option>
              ))}
            </Select>
          </Field>

          <Controller
            name="powerbankId"
            control={control}
            render={({ field }) => (
              <PowerbankSelector
                shopId={shopId || null}
                value={field.value}
                onChange={field.onChange}
                error={errors.powerbankId?.message}
              />
            )}
          />

          <Controller
            name="customerEmail"
            control={control}
            render={({ field }) => (
              <UserSearchInput value={field.value} onChange={field.onChange} error={errors.customerEmail?.message} />
            )}
          />

          {customerId && customer.isLoading ? <Skeleton className="h-44 w-full rounded-2xl" /> : null}
          {customer.isError ? (
            <Alert
              tone="danger"
              title="Could not load the customer details"
              action={
                <Button type="button" size="sm" variant="secondary" onClick={() => void customer.refetch()}>
                  Retry
                </Button>
              }
            >
              {errorMessage(customer.error, 'Try again in a moment.')}
            </Alert>
          ) : null}
          {needsRecord ? (
            <Alert
              tone="warning"
              title="First rental: customer details needed"
              action={
                <Button type="button" size="sm" onClick={() => setRecording(true)}>
                  Add customer details
                </Button>
              }
            >
              Take this customer&apos;s photo and address before handing over a powerbank.
            </Alert>
          ) : null}
          {customer.data?.record ? (
            <div>
              <p className="mb-1.5 text-sm font-medium">Check this is the same person</p>
              <CustomerIdentityCard identity={customer.data} onEdit={() => setRecording(true)} />
            </div>
          ) : null}

          <Button type="submit" size="lg" className="w-full" loading={mutation.isPending} disabled={needsRecord}>
            <BatteryCharging className="h-4 w-4" />
            Start rental
          </Button>
        </form>
        {recording && customer.data ? (
          <Modal
            open
            onClose={() => setRecording(false)}
            size="lg"
            title="Customer details"
            description={customer.data.email}
          >
            <CustomerRecordForm
              key={customer.data.userId}
              identity={customer.data}
              onSaved={() => setRecording(false)}
              onCancel={() => setRecording(false)}
            />
          </Modal>
        ) : null}
      </CardBody>
    </Card>
  );
}
