'use client';

import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PackagePlus, Pencil, ShoppingBag } from 'lucide-react';
import { AuthGuard } from '@/components/auth-guard';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Field, Input, Select } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { PageHeader } from '@/components/ui/page-header';
import { SkeletonRows } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { queryKeys, useShops } from '@/hooks/queries';
import { createAccessory, getAccessories, updateAccessory, type AccessoryResponse } from '@/lib/api-client';
import { createAccessorySchema } from '@mezzo/shared-types';
import { formatKobo, koboToNairaInput, parseNairaToKobo } from '@/lib/money';
import { errorMessage } from '@/lib/utils';

const LOW_STOCK = 3;

interface Draft {
  name: string;
  price: string;
  stock: string;
}

interface DraftErrors {
  shopId?: string;
  name?: string;
  price?: string;
  stock?: string;
}

const FIELD_FOR_PATH: Record<string, keyof DraftErrors> = {
  shopId: 'shopId',
  name: 'name',
  priceAmount: 'price',
  stockLevel: 'stock',
};

function validate(shopId: string, draft: Draft) {
  const stock = draft.stock.trim();
  const result = createAccessorySchema.safeParse({
    shopId,
    name: draft.name,
    priceAmount: parseNairaToKobo(draft.price) ?? Number.NaN,
    priceCurrency: 'NGN',
    stockLevel: /^\d+$/.test(stock) ? Number(stock) : Number.NaN,
  });
  if (result.success) {
    return { data: result.data, errors: {} };
  }
  const errors: DraftErrors = {};
  for (const issue of result.error.issues) {
    const field = FIELD_FOR_PATH[String(issue.path[0])];
    if (field && !errors[field]) {
      errors[field] = issue.message;
    }
  }
  return { data: null, errors };
}

function AccessoryFields({
  draft,
  errors,
  onChange,
  idPrefix,
}: {
  draft: Draft;
  errors: DraftErrors;
  onChange: (draft: Draft) => void;
  idPrefix: string;
}) {
  return (
    <>
      <Field label="Name" htmlFor={`${idPrefix}-name`} error={errors.name}>
        <Input
          id={`${idPrefix}-name`}
          value={draft.name}
          onChange={(event) => onChange({ ...draft, name: event.target.value })}
          placeholder="e.g. USB-C cable"
          aria-invalid={Boolean(errors.name)}
        />
      </Field>
      <Field label="Price (₦)" htmlFor={`${idPrefix}-price`} error={errors.price}>
        <Input
          id={`${idPrefix}-price`}
          inputMode="decimal"
          value={draft.price}
          onChange={(event) => onChange({ ...draft, price: event.target.value })}
          aria-invalid={Boolean(errors.price)}
        />
      </Field>
      <Field label="In stock" htmlFor={`${idPrefix}-stock`} error={errors.stock}>
        <Input
          id={`${idPrefix}-stock`}
          inputMode="numeric"
          value={draft.stock}
          onChange={(event) => onChange({ ...draft, stock: event.target.value.replace(/\D/g, '') })}
          aria-invalid={Boolean(errors.stock)}
        />
      </Field>
    </>
  );
}

function CreateAccessoryCard() {
  const queryClient = useQueryClient();
  const { data: shops = [] } = useShops();
  const [shopId, setShopId] = useState('');
  const [draft, setDraft] = useState<Draft>({ name: '', price: '', stock: '' });
  const [errors, setErrors] = useState<DraftErrors>({});

  const mutation = useMutation({
    mutationFn: createAccessory,
    onSuccess: async (created) => {
      toast.success(`${created.name} added`);
      setDraft({ name: '', price: '', stock: '' });
      await queryClient.invalidateQueries({ queryKey: queryKeys.accessories });
    },
    onError: (error) => toast.error(errorMessage(error, 'Could not add the accessory')),
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const { data, errors: next } = validate(shopId, draft);
    setErrors(next);
    if (data) {
      mutation.mutate(data);
    }
  };

  return (
    <Card className="mb-8">
      <CardHeader title="Add an accessory" description="Staff can sell it from the staff page once it is in stock." />
      <CardBody>
        <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 items-start gap-4 md:grid-cols-[1fr_1fr_9rem_8rem_auto]">
          <Field label="Shop" htmlFor="new-accessory-shop" error={errors.shopId}>
            <Select
              id="new-accessory-shop"
              value={shopId}
              onChange={(event) => setShopId(event.target.value)}
              aria-invalid={Boolean(errors.shopId)}
            >
              <option value="">Select a shop</option>
              {shops.map((shop) => (
                <option key={shop.id} value={shop.id}>
                  {shop.name}
                </option>
              ))}
            </Select>
          </Field>
          <AccessoryFields draft={draft} errors={errors} onChange={setDraft} idPrefix="new-accessory" />
          <Button type="submit" loading={mutation.isPending} className="md:mt-7">
            <PackagePlus className="h-4 w-4" />
            Add
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}

function EditAccessoryModal({ accessory, onClose }: { accessory: AccessoryResponse; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft>({
    name: accessory.name,
    price: koboToNairaInput(Number(accessory.priceAmount)),
    stock: String(accessory.stockLevel),
  });
  const [errors, setErrors] = useState<DraftErrors>({});

  const mutation = useMutation({
    mutationFn: (data: { name: string; priceAmount: number; stockLevel: number }) => updateAccessory(accessory.id, data),
    onSuccess: async (updated) => {
      toast.success(`${updated.name} updated`);
      await queryClient.invalidateQueries({ queryKey: queryKeys.accessories });
      onClose();
    },
    onError: (error) => toast.error(errorMessage(error, 'Could not update the accessory')),
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const { data, errors: next } = validate(accessory.shopId, draft);
    setErrors(next);
    if (data) {
      mutation.mutate({ name: data.name, priceAmount: data.priceAmount, stockLevel: data.stockLevel });
    }
  };

  return (
    <Modal open onClose={onClose} dismissible={!mutation.isPending} title={`Edit ${accessory.name}`} description="Update the price or restock.">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <AccessoryFields draft={draft} errors={errors} onChange={setDraft} idPrefix="edit-accessory" />
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function AccessoriesContent() {
  const { data: shops = [] } = useShops();
  const query = useQuery({ queryKey: queryKeys.accessories, queryFn: getAccessories });
  const [editing, setEditing] = useState<AccessoryResponse | null>(null);
  const shopName = (shopId: string) => shops.find((shop) => shop.id === shopId)?.name ?? 'Unknown shop';
  const items = [...(query.data?.items ?? [])].sort(
    (a, b) => shopName(a.shopId).localeCompare(shopName(b.shopId)) || a.name.localeCompare(b.name),
  );

  return (
    <>
      <PageHeader eyebrow="Inventory" title="Accessories" description="Cables, chargers and add-ons staff sell at the counter." />
      <CreateAccessoryCard />
      <Card className="overflow-hidden">
        {query.isLoading ? (
          <CardBody>
            <SkeletonRows rows={5} />
          </CardBody>
        ) : query.isError ? (
          <CardBody>
            <Alert tone="danger" title="Could not load accessories">
              {errorMessage(query.error, 'Try again in a moment.')}
            </Alert>
          </CardBody>
        ) : items.length === 0 ? (
          <EmptyState icon={<ShoppingBag className="h-6 w-6" />} title="No accessories yet" description="Add your first one above." />
        ) : (
          <ul className="stagger divide-y divide-line-soft">
            {items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-4 px-5 py-3.5">
                <div className="min-w-0 flex-1 basis-full sm:basis-0">
                  <p className="font-medium">{item.name}</p>
                  <p className="text-sm text-fog">{shopName(item.shopId)}</p>
                </div>
                <p className="font-medium tabular">{formatKobo(item.priceAmount, item.priceCurrency)}</p>
                <Badge tone={item.stockLevel === 0 ? 'danger' : item.stockLevel <= LOW_STOCK ? 'amber' : 'mint'}>
                  {item.stockLevel === 0 ? 'Out of stock' : `${item.stockLevel} in stock`}
                </Badge>
                <Button size="icon" variant="ghost" aria-label={`Edit ${item.name}`} onClick={() => setEditing(item)}>
                  <Pencil className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {editing ? <EditAccessoryModal key={editing.id} accessory={editing} onClose={() => setEditing(null)} /> : null}
    </>
  );
}

export default function AccessoriesPage() {
  return (
    <AuthGuard require="admin">
      <AccessoriesContent />
    </AuthGuard>
  );
}
