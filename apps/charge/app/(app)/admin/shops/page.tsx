'use client';

import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, Plus, Store, Trash2, UserMinus, UserPlus, Users } from 'lucide-react';
import { AuthGuard } from '@/components/auth-guard';
import { DeleteShopModal } from '@/components/admin/delete-shop-modal';
import { StaffAssignmentModal } from '@/components/staff-assignment-modal';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardBody } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Field, Input } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton, SkeletonCard } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { queryKeys, useShops } from '@/hooks/queries';
import {
  createShop,
  getShopStaff,
  removeStaffFromShop,
  type ShopResponse,
  type StaffAssignment,
} from '@/lib/api-client';
import { errorMessage, formatDate } from '@/lib/utils';

function CreateShopModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [errors, setErrors] = useState<{ name?: string; location?: string }>({});

  const mutation = useMutation({
    mutationFn: createShop,
    onSuccess: async (shop) => {
      toast.success(`${shop.name} created`);
      await queryClient.invalidateQueries({ queryKey: queryKeys.shops });
      onClose();
    },
    onError: (error) => toast.error(errorMessage(error, 'Could not create the shop')),
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const next = {
      name: name.trim() ? undefined : 'Give the shop a name',
      location: location.trim() ? undefined : 'Add an address customers can find',
    };
    setErrors(next);
    if (!next.name && !next.location) {
      mutation.mutate({ name: name.trim(), location: location.trim() });
    }
  };

  return (
    <Modal open onClose={onClose} dismissible={!mutation.isPending} icon={<Store className="h-5 w-5" />} title="New shop">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Field label="Name" htmlFor="shop-name" error={errors.name}>
          <Input id="shop-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Victoria Island" autoFocus aria-invalid={Boolean(errors.name)} />
        </Field>
        <Field label="Location" htmlFor="shop-location" error={errors.location}>
          <Input
            id="shop-location"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            placeholder="e.g. 12 Adeola Odeku St, VI, Lagos"
            aria-invalid={Boolean(errors.location)}
          />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            Create shop
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ShopCard({ shop }: { shop: ShopResponse }) {
  const queryClient = useQueryClient();
  const [assigning, setAssigning] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [removing, setRemoving] = useState<StaffAssignment | null>(null);
  const staff = useQuery({ queryKey: queryKeys.shopStaff(shop.id), queryFn: () => getShopStaff(shop.id) });

  const removal = useMutation({
    mutationFn: (userId: string) => removeStaffFromShop(shop.id, userId),
    onSuccess: async () => {
      toast.success(`${removing?.userEmail ?? 'Staff member'} removed from ${shop.name}`);
      setRemoving(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.shopStaff(shop.id) });
    },
    onError: (error) => toast.error(errorMessage(error, 'Could not remove staff')),
  });

  return (
    <Card className="flex flex-col">
      <CardBody className="flex-1">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-mint/10 text-mint">
            <Store className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-xl">{shop.name}</h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-fog">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{shop.location}</span>
            </p>
          </div>
          <Button size="icon" variant="ghost" aria-label={`Delete ${shop.name}`} onClick={() => setDeleting(true)}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>

        <div className="mt-5 flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-mute">
            <Users className="h-3.5 w-3.5" />
            Staff
          </p>
          <Button size="sm" variant="ghost" onClick={() => setAssigning(true)}>
            <UserPlus className="h-4 w-4" />
            Assign
          </Button>
        </div>

        {staff.isLoading ? (
          <div className="mt-2 space-y-2">
            <Skeleton className="h-11 rounded-xl" />
            <Skeleton className="h-11 rounded-xl" />
          </div>
        ) : staff.isError ? (
          <Alert tone="danger" className="mt-2">
            {errorMessage(staff.error, 'Could not load staff.')}
          </Alert>
        ) : staff.data && staff.data.length > 0 ? (
          <ul className="mt-2 space-y-1.5">
            {staff.data.map((assignment) => (
              <li key={assignment.id} className="flex items-center gap-3 rounded-xl bg-surface-2 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{assignment.userEmail}</p>
                  <p className="text-xs text-mute">Since {formatDate(assignment.assignedAt)}</p>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Remove ${assignment.userEmail}`}
                  onClick={() => setRemoving(assignment)}
                >
                  <UserMinus className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 rounded-xl border border-dashed border-line px-3 py-4 text-center text-sm text-fog">
            No staff assigned yet
          </p>
        )}
      </CardBody>
      <p className="border-t border-line-soft px-6 py-3 text-xs text-mute">Opened {formatDate(shop.createdAt)}</p>

      {deleting ? <DeleteShopModal shop={shop} onClose={() => setDeleting(false)} /> : null}

      {assigning ? (
        <StaffAssignmentModal
          shop={shop}
          assignedUserIds={(staff.data ?? []).map((assignment) => assignment.userId)}
          onClose={() => setAssigning(false)}
        />
      ) : null}

      <Modal
        open={removing !== null}
        onClose={() => setRemoving(null)}
        dismissible={!removal.isPending}
        size="sm"
        title="Remove staff member?"
        description={removing ? `${removing.userEmail} will lose access to ${shop.name}.` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoving(null)} disabled={removal.isPending}>
              Cancel
            </Button>
            <Button variant="danger" loading={removal.isPending} onClick={() => removing && removal.mutate(removing.userId)}>
              Remove
            </Button>
          </>
        }
      >
        <p className="text-sm text-fog">They keep their account and role; you can assign them again later.</p>
      </Modal>
    </Card>
  );
}

function ShopsContent() {
  const shops = useShops();
  const [creating, setCreating] = useState(false);

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Shops & staff"
        description="Where powerbanks live, and who looks after them."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" />
            New shop
          </Button>
        }
      />
      {shops.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Loading shops">
          {[0, 1, 2].map((key) => (
            <SkeletonCard key={key} lines={4} />
          ))}
        </div>
      ) : shops.isError ? (
        <Alert tone="danger" title="Could not load shops">
          {errorMessage(shops.error, 'Try again in a moment.')}
        </Alert>
      ) : shops.data && shops.data.length > 0 ? (
        <div className="stagger grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shops.data.map((shop) => (
            <ShopCard key={shop.id} shop={shop} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<Store className="h-6 w-6" />}
          title="No shops yet"
          description="Create your first shop, then add powerbanks and assign staff to it."
          action={
            <Button onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" />
              New shop
            </Button>
          }
        />
      )}
      {creating ? <CreateShopModal onClose={() => setCreating(false)} /> : null}
    </>
  );
}

export default function ShopsPage() {
  return (
    <AuthGuard require="admin">
      <ShopsContent />
    </AuthGuard>
  );
}
