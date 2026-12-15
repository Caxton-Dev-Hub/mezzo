'use client';

import { useMutation } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { BatteryCharging } from 'lucide-react';
import { UserSearchInput } from './user-search-input';
import { PowerbankSelector } from './powerbank-selector';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Card, CardBody, CardHeader } from './ui/card';
import { Field, Select } from './ui/field';
import { toast } from './ui/toast';
import { useInvalidateRentalData, useShops } from '@/hooks/queries';
import { checkout } from '@/lib/api-client';
import { classifyCheckoutError, type CheckoutProblem } from '@/lib/checkout-errors';
import { errorMessage, shortRef } from '@/lib/utils';

const checkoutSchema = z.object({
  shopId: z.string().uuid('Choose a shop'),
  powerbankId: z.string().uuid('Choose a powerbank'),
  customerEmail: z.string().email('Enter the customer’s email'),
});

type CheckoutForm = z.infer<typeof checkoutSchema>;

const STAFF_COPY: Partial<Record<CheckoutProblem, string>> = {
  PHONE_NOT_VERIFIED: 'The customer must verify their phone number in the app before renting.',
  ID_NOT_VERIFIED: "The customer's identity has not been approved yet.",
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
  } = useForm<CheckoutForm>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: { shopId: '', powerbankId: '', customerEmail: '' },
  });

  const shopId = watch('shopId');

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
      <CardHeader title="New rental" description="Hand a powerbank to a verified customer." />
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

          <Button type="submit" size="lg" className="w-full" loading={mutation.isPending}>
            <BatteryCharging className="h-4 w-4" />
            Start rental
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
