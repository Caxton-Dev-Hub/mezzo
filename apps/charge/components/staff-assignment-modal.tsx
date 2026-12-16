'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { Alert } from './ui/alert';
import { Button, ButtonLink } from './ui/button';
import { Modal } from './ui/modal';
import { SkeletonRows } from './ui/skeleton';
import { toast } from './ui/toast';
import { queryKeys } from '@/hooks/queries';
import { assignStaffToShop, getUsers, type ShopResponse } from '@/lib/api-client';
import { cn, errorMessage } from '@/lib/utils';

interface StaffAssignmentModalProps {
  shop: ShopResponse;
  assignedUserIds: string[];
  onClose: () => void;
}

export function StaffAssignmentModal({ shop, assignedUserIds, onClose }: StaffAssignmentModalProps) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const users = useQuery({ queryKey: [...queryKeys.users, 'STAFF'], queryFn: () => getUsers('STAFF') });

  const mutation = useMutation({
    mutationFn: (userId: string) => assignStaffToShop(shop.id, userId),
    onSuccess: async (assignment) => {
      toast.success(`${assignment.userEmail} now works at ${shop.name}`);
      await queryClient.invalidateQueries({ queryKey: queryKeys.shopStaff(shop.id) });
      onClose();
    },
    onError: (error) => toast.error(errorMessage(error, 'Could not assign staff')),
  });

  const candidates = (users.data ?? []).filter(
    (user) => user.status === 'ACTIVE' && user.emailVerified && !assignedUserIds.includes(user.id),
  );

  return (
    <Modal
      open
      onClose={onClose}
      dismissible={!mutation.isPending}
      icon={<UserPlus className="h-5 w-5" />}
      title={`Assign staff to ${shop.name}`}
      description="Only verified users with the Staff role can be assigned."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button disabled={!selected} loading={mutation.isPending} onClick={() => selected && mutation.mutate(selected)}>
            Assign
          </Button>
        </>
      }
    >
      {users.isLoading ? (
        <SkeletonRows rows={3} />
      ) : users.isError ? (
        <Alert tone="danger">{errorMessage(users.error, 'Could not load users.')}</Alert>
      ) : candidates.length === 0 ? (
        <Alert
          tone="info"
          title="No staff available"
          action={
            <ButtonLink href="/admin/users" size="sm" variant="secondary">
              Manage users
            </ButtonLink>
          }
        >
          Give someone the Staff role on the Users page first, then assign them here.
        </Alert>
      ) : (
        <ul role="listbox" aria-label="Staff members" className="max-h-72 space-y-1.5 overflow-y-auto">
          {candidates.map((user) => (
            <li key={user.id}>
              <button
                type="button"
                role="option"
                aria-selected={selected === user.id}
                onClick={() => setSelected(user.id)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors',
                  selected === user.id ? 'border-mint bg-mint/5' : 'border-line hover:bg-surface-2',
                )}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink-2 text-xs font-medium uppercase text-fog">
                  {(user.nickname ?? user.email).slice(0, 2)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{user.nickname ?? user.email}</span>
                  {user.nickname ? <span className="block truncate text-xs text-fog">{user.email}</span> : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
