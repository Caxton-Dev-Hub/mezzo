'use client';

import { Field, Select } from './ui/field';
import { useAvailablePowerbanks } from '@/hooks/queries';

interface PowerbankSelectorProps {
  shopId: string | null;
  value: string;
  onChange: (powerbankId: string) => void;
  error?: string;
}

export function PowerbankSelector({ shopId, value, onChange, error }: PowerbankSelectorProps) {
  const { data, isLoading } = useAvailablePowerbanks(shopId ?? undefined, Boolean(shopId));
  const units = [...(data?.items ?? [])].sort((a, b) => Number(a.number) - Number(b.number));

  const placeholder = !shopId
    ? 'Choose a shop first'
    : isLoading
      ? 'Loading powerbanks…'
      : units.length === 0
        ? 'No powerbanks available at this shop'
        : 'Choose a powerbank';

  return (
    <Field label="Powerbank" htmlFor="powerbankId" error={error}>
      <Select
        id="powerbankId"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={!shopId || isLoading || units.length === 0}
      >
        <option value="">{placeholder}</option>
        {units.map((unit) => (
          <option key={unit.id} value={unit.id}>
            Powerbank #{unit.number}
          </option>
        ))}
      </Select>
    </Field>
  );
}
