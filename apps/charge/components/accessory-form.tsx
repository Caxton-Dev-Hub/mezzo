'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Minus, Plus, ShoppingBag } from 'lucide-react';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Card, CardBody, CardHeader } from './ui/card';
import { Field, Select } from './ui/field';
import { toast } from './ui/toast';
import { queryKeys } from '@/hooks/queries';
import { getAccessories, recordSale } from '@/lib/api-client';
import { formatKobo } from '@/lib/money';
import { errorMessage } from '@/lib/utils';

const saleSchema = z.object({
  accessoryId: z.string().uuid('Choose an accessory'),
  quantity: z.number().int().min(1, 'At least 1').max(99),
});

type SaleForm = z.infer<typeof saleSchema>;

export function AccessoryForm() {
  const queryClient = useQueryClient();
  const accessories = useQuery({ queryKey: queryKeys.accessories, queryFn: getAccessories });

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<SaleForm>({
    resolver: zodResolver(saleSchema),
    defaultValues: { accessoryId: '', quantity: 1 },
  });

  const accessoryId = watch('accessoryId');
  const quantity = watch('quantity');
  const selected = accessories.data?.items.find((item) => item.id === accessoryId);
  const total = selected && Number.isInteger(quantity) ? Number(selected.priceAmount) * quantity : null;

  const mutation = useMutation({
    mutationFn: recordSale,
    onSuccess: async (sale) => {
      toast.success(`Sale recorded · ${formatKobo(sale.totalAmount, sale.totalCurrency)}`);
      reset({ accessoryId: '', quantity: 1 });
      await queryClient.invalidateQueries({ queryKey: queryKeys.accessories });
    },
  });

  return (
    <Card>
      <CardHeader title="Accessory sale" description="Record a cable, adapter or other accessory sold at the counter." />
      <CardBody>
        <form onSubmit={(event) => void handleSubmit((data) => mutation.mutate(data))(event)} className="space-y-5" noValidate>
          {mutation.isError ? <Alert tone="danger">{errorMessage(mutation.error, 'Could not record the sale')}</Alert> : null}

          <Field label="Accessory" htmlFor="accessoryId" error={errors.accessoryId?.message}>
            <Select id="accessoryId" disabled={accessories.isLoading} {...register('accessoryId')}>
              <option value="">{accessories.isLoading ? 'Loading accessories…' : 'Choose an accessory'}</option>
              {accessories.data?.items.map((item) => (
                <option key={item.id} value={item.id} disabled={item.stockLevel === 0}>
                  {item.name} · {formatKobo(item.priceAmount, item.priceCurrency)} ·{' '}
                  {item.stockLevel === 0 ? 'out of stock' : `${item.stockLevel} in stock`}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Quantity" htmlFor="quantity" error={errors.quantity?.message}>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="icon"
                aria-label="Decrease quantity"
                onClick={() => setValue('quantity', Math.max(1, (quantity || 1) - 1))}
              >
                <Minus className="h-4 w-4" />
              </Button>
              <input
                id="quantity"
                type="number"
                min={1}
                max={selected?.stockLevel ?? 99}
                className="h-10 w-20 rounded-xl border border-line bg-surface text-center font-medium tabular focus:border-mint focus:outline-none focus:ring-4 focus:ring-mint/10"
                {...register('quantity', { valueAsNumber: true })}
              />
              <Button
                variant="secondary"
                size="icon"
                aria-label="Increase quantity"
                onClick={() => setValue('quantity', Math.min(selected?.stockLevel ?? 99, (quantity || 0) + 1))}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </Field>

          <div className="flex items-center justify-between rounded-xl bg-surface-2 px-4 py-3">
            <span className="text-sm text-fog">Total</span>
            <span className="font-display text-2xl tabular">
              {total !== null && selected ? formatKobo(total, selected.priceCurrency) : '—'}
            </span>
          </div>

          <Button type="submit" size="lg" className="w-full" loading={mutation.isPending}>
            <ShoppingBag className="h-4 w-4" />
            Record sale
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
