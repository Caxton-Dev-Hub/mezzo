'use client';

import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { Alert } from '../ui/alert';
import { Button } from '../ui/button';
import { Field, Input, Textarea } from '../ui/field';
import { Modal } from '../ui/modal';
import { toast } from '../ui/toast';
import { queryKeys } from '@/hooks/queries';
import { deleteShop, type ShopResponse } from '@/lib/api-client';
import { errorMessage } from '@/lib/utils';

interface DeleteShopModalProps {
  shop: ShopResponse;
  onClose: () => void;
}

export function DeleteShopModal({ shop, onClose }: DeleteShopModalProps) {
  const queryClient = useQueryClient();
  const [typedName, setTypedName] = useState('');
  const [reason, setReason] = useState('');
  const ready = typedName.trim() === shop.name.trim() && reason.trim().length > 0;

  const mutation = useMutation({
    mutationFn: () => deleteShop(shop.id, { reason: reason.trim() }),
    onSuccess: async (deleted) => {
      toast.success(
        `${shop.name} deleted with ${deleted.powerbanks} powerbank(s), ${deleted.rentals} rental(s) and ${deleted.accessories} accessory item(s)`,
      );
      onClose();
      await Promise.all(
        [queryKeys.shops, queryKeys.rentals, queryKeys.accessories, queryKeys.dashboard, ['powerbanks']].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (ready) {
      mutation.mutate();
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      dismissible={!mutation.isPending}
      icon={<Trash2 className="h-5 w-5" />}
      title={`Delete ${shop.name}?`}
      description="This cannot be undone."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Alert tone="warning" title="Deleted with the shop">
          Its powerbanks, rental history, accessories, accessory sales and staff assignments. Unreturned rentals go too, so
          charge any replacements first.
        </Alert>
        <p className="text-sm text-fog">
          Payment records, customer debts and staff accounts are kept. A shop with rentals still out cannot be deleted.
        </p>
        {mutation.isError ? (
          <Alert tone="danger">{errorMessage(mutation.error, 'Could not delete the shop')}</Alert>
        ) : null}
        <Field label={`Type "${shop.name}" to confirm`} htmlFor="delete-shop-name">
          <Input
            id="delete-shop-name"
            value={typedName}
            onChange={(event) => setTypedName(event.target.value)}
            autoComplete="off"
          />
        </Field>
        <Field label="Reason" htmlFor="delete-shop-reason" hint="Recorded in the audit log.">
          <Textarea
            id="delete-shop-reason"
            rows={2}
            maxLength={2000}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" disabled={!ready} loading={mutation.isPending}>
            Delete shop
          </Button>
        </div>
      </form>
    </Modal>
  );
}
