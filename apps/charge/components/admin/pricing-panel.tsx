'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { updatePricingSchema, type UpdatePricingDto } from '@mezzo/shared-types';
import { AlarmClock, Banknote, Clock, Pencil, ShieldAlert } from 'lucide-react';
import { Alert } from '../ui/alert';
import { Button } from '../ui/button';
import { Card, CardBody, CardHeader } from '../ui/card';
import { Field, Input, Textarea } from '../ui/field';
import { Skeleton } from '../ui/skeleton';
import { toast } from '../ui/toast';
import { queryKeys } from '@/hooks/queries';
import { getChargePricing, updateChargePricing, type PricingResponse } from '@/lib/api-client';
import { formatKobo, koboToNairaInput, parseNairaToKobo } from '@/lib/money';
import { errorMessage, formatDateTime, formatHours } from '@/lib/utils';

const HOUR_MS = 3_600_000;

interface Draft {
  baseRate: string;
  hourlyOverage: string;
  maxOverage: string;
  durationHours: string;
  effectiveFrom: string;
  reason: string;
}

type DraftErrors = Partial<Record<keyof Draft, string>>;

const FIELD_FOR: Record<string, keyof Draft> = {
  base_rate_amount: 'baseRate',
  hourly_overage_amount: 'hourlyOverage',
  max_overage_amount: 'maxOverage',
  rental_duration_ms: 'durationHours',
  effective_from: 'effectiveFrom',
  reason: 'reason',
};

const MESSAGES: Record<keyof Draft, string> = {
  baseRate: 'Enter a base rate of at least ₦1',
  hourlyOverage: 'Enter an hourly overage of ₦0 or more',
  maxOverage: 'The overage cap must be at least the hourly overage',
  durationHours: 'Rentals last between 1 and 168 hours',
  effectiveFrom: 'Pick when this pricing starts',
  reason: 'Give a reason between 10 and 500 characters',
};

function toLocalInput(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function draftFrom(pricing: PricingResponse): Draft {
  return {
    baseRate: koboToNairaInput(pricing.base_rate_amount),
    hourlyOverage: koboToNairaInput(pricing.hourly_overage_amount),
    maxOverage: koboToNairaInput(pricing.max_overage_amount),
    durationHours: String(pricing.rental_duration_ms / HOUR_MS),
    effectiveFrom: toLocalInput(new Date()),
    reason: '',
  };
}

function toDto(draft: Draft): { dto: UpdatePricingDto | null; errors: DraftErrors } {
  const hours = Number(draft.durationHours);
  const effective = new Date(draft.effectiveFrom);
  const candidate = {
    base_rate_amount: parseNairaToKobo(draft.baseRate) ?? -1,
    hourly_overage_amount: parseNairaToKobo(draft.hourlyOverage) ?? -1,
    max_overage_amount: parseNairaToKobo(draft.maxOverage) ?? -1,
    rental_duration_ms: Number.isInteger(hours) ? hours * HOUR_MS : -1,
    effective_from: Number.isNaN(effective.getTime()) ? '' : effective.toISOString(),
    reason: draft.reason.trim(),
  };
  const result = updatePricingSchema.safeParse(candidate);
  if (result.success) {
    return { dto: result.data, errors: {} };
  }
  const errors: DraftErrors = {};
  for (const issue of result.error.issues) {
    const field = FIELD_FOR[String(issue.path[0])];
    if (field && !errors[field]) {
      errors[field] = MESSAGES[field];
    }
  }
  return { dto: null, errors };
}

function PricingFact({ icon, label, value, hint }: { icon: ReactNode; label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border border-line-soft bg-surface-2 p-5">
      <div className="flex items-center gap-2 text-sm text-fog">
        {icon}
        {label}
      </div>
      <p className="mt-2 font-display text-3xl tabular">{value}</p>
      <p className="mt-1 text-xs text-mute">{hint}</p>
    </div>
  );
}

export function PricingPanel() {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<DraftErrors>({});

  const query = useQuery({ queryKey: queryKeys.adminPricing, queryFn: getChargePricing });

  const mutation = useMutation({
    mutationFn: updateChargePricing,
    onSuccess: async (saved) => {
      const startsLater = new Date(saved.effective_from).getTime() > Date.now();
      toast.success(startsLater ? `New pricing starts ${formatDateTime(saved.effective_from)}` : 'New pricing is live');
      setDraft(null);
      await queryClient.invalidateQueries({ queryKey: ['pricing'] });
    },
    onError: (error) => toast.error(errorMessage(error, 'Could not save pricing')),
  });

  if (query.isLoading) {
    return (
      <Card>
        <CardBody className="grid grid-cols-1 gap-4 md:grid-cols-2" role="status" aria-label="Loading pricing">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-32 rounded-xl" />
          ))}
        </CardBody>
      </Card>
    );
  }

  if (query.isError || !query.data) {
    return (
      <Alert tone="danger" title="Could not load pricing">
        {errorMessage(query.error, 'Try again in a moment.')}
      </Alert>
    );
  }

  const pricing = query.data;

  if (!draft) {
    return (
      <Card className="animate-rise-in">
        <CardHeader
          title="Current pricing"
          description={`In effect since ${formatDateTime(pricing.effective_from)}`}
          action={
            <Button
              size="sm"
              onClick={() => {
                setErrors({});
                setDraft(draftFrom(pricing));
              }}
            >
              <Pencil className="h-4 w-4" />
              Edit pricing
            </Button>
          }
        />
        <CardBody className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <PricingFact
            icon={<Banknote className="h-4 w-4 text-mint" />}
            label="Base rate"
            value={formatKobo(pricing.base_rate_amount, pricing.base_rate_currency)}
            hint={`Covers the first ${formatHours(pricing.rental_duration_ms)}`}
          />
          <PricingFact
            icon={<Clock className="h-4 w-4 text-mint" />}
            label="Rental window"
            value={formatHours(pricing.rental_duration_ms)}
            hint="Before overage starts"
          />
          <PricingFact
            icon={<AlarmClock className="h-4 w-4 text-seller" />}
            label="Hourly overage"
            value={formatKobo(pricing.hourly_overage_amount, pricing.base_rate_currency)}
            hint="Per started hour after the window"
          />
          <PricingFact
            icon={<ShieldAlert className="h-4 w-4 text-danger" />}
            label="Overage cap"
            value={formatKobo(pricing.max_overage_amount, pricing.base_rate_currency)}
            hint="The most overage a rental can add"
          />
        </CardBody>
      </Card>
    );
  }

  const set = (key: keyof Draft) => (event: { target: { value: string } }) =>
    setDraft({ ...draft, [key]: event.target.value });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const { dto, errors: next } = toDto(draft);
    setErrors(next);
    if (dto) {
      mutation.mutate(dto);
    }
  };

  return (
    <Card className="animate-rise-in">
      <CardHeader title="Edit pricing" description="Amounts are in naira. Changes apply to rentals started after the effective time." />
      <CardBody>
        <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <Field label="Base rate (₦)" htmlFor="base-rate" error={errors.baseRate}>
            <Input id="base-rate" inputMode="decimal" value={draft.baseRate} onChange={set('baseRate')} aria-invalid={Boolean(errors.baseRate)} />
          </Field>
          <Field label="Rental window (hours)" htmlFor="duration" error={errors.durationHours} hint="1 to 168 hours">
            <Input
              id="duration"
              type="number"
              min={1}
              max={168}
              step={1}
              value={draft.durationHours}
              onChange={set('durationHours')}
              aria-invalid={Boolean(errors.durationHours)}
            />
          </Field>
          <Field label="Hourly overage (₦)" htmlFor="hourly-overage" error={errors.hourlyOverage}>
            <Input
              id="hourly-overage"
              inputMode="decimal"
              value={draft.hourlyOverage}
              onChange={set('hourlyOverage')}
              aria-invalid={Boolean(errors.hourlyOverage)}
            />
          </Field>
          <Field label="Overage cap (₦)" htmlFor="max-overage" error={errors.maxOverage}>
            <Input id="max-overage" inputMode="decimal" value={draft.maxOverage} onChange={set('maxOverage')} aria-invalid={Boolean(errors.maxOverage)} />
          </Field>
          <Field
            label="Effective from"
            htmlFor="effective-from"
            error={errors.effectiveFrom}
            hint="Your local time. Now or earlier applies immediately."
            className="md:col-span-2"
          >
            <Input
              id="effective-from"
              type="datetime-local"
              value={draft.effectiveFrom}
              onChange={set('effectiveFrom')}
              aria-invalid={Boolean(errors.effectiveFrom)}
            />
          </Field>
          <Field
            label="Reason for change"
            htmlFor="pricing-reason"
            error={errors.reason}
            hint={`${draft.reason.trim().length}/500. Recorded in the audit log.`}
            className="md:col-span-2"
          >
            <Textarea id="pricing-reason" rows={3} value={draft.reason} onChange={set('reason')} aria-invalid={Boolean(errors.reason)} />
          </Field>
          <div className="flex justify-end gap-2 md:col-span-2">
            <Button type="button" variant="secondary" onClick={() => setDraft(null)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              Save pricing
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
