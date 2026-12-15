'use client';

import { useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Crown, Shield, Trash2 } from 'lucide-react';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Field, Input, Select, Textarea } from '../ui/field';
import { Modal } from '../ui/modal';
import { toast } from '../ui/toast';
import { queryKeys } from '@/hooks/queries';
import {
  deleteUser,
  toggleUserPremium,
  updateUserNickname,
  updateUserRole,
  verifyUserEmail,
  type UserListResponse,
  type UserRole,
} from '@/lib/api-client';
import { errorMessage, formatDate, titleCase } from '@/lib/utils';
import { ROLE_TONE } from './role-tone';

const ROLES: UserRole[] = ['USER', 'STAFF', 'ADMIN', 'ARBITER'];


function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="border-t border-line-soft pt-4 first:border-t-0 first:pt-0">
      <h3 className="text-sm font-medium">{title}</h3>
      <p className="mb-3 text-xs text-mute">{description}</p>
      {children}
    </section>
  );
}

interface ManageUserModalProps {
  user: UserListResponse;
  isSelf: boolean;
  onClose: () => void;
}

export function ManageUserModal({ user, isSelf, onClose }: ManageUserModalProps) {
  const queryClient = useQueryClient();
  const [nickname, setNickname] = useState(user.nickname ?? '');
  const [role, setRole] = useState<UserRole>(user.role);
  const [roleReason, setRoleReason] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const done = (message: string, close = false) => async () => {
    toast.success(message);
    await queryClient.invalidateQueries({ queryKey: queryKeys.users });
    if (close) {
      onClose();
    }
  };
  const failed = (fallback: string) => (error: unknown) => toast.error(errorMessage(error, fallback));

  const nicknameMutation = useMutation({
    mutationFn: () => updateUserNickname(user.id, nickname.trim() || null),
    onSuccess: done('Nickname saved'),
    onError: failed('Could not save the nickname'),
  });
  const roleMutation = useMutation({
    mutationFn: () => updateUserRole(user.id, { role, reason: roleReason.trim() }),
    onSuccess: done(`${user.email} is now ${titleCase(role).toLowerCase()}`, true),
    onError: failed('Could not change the role'),
  });
  const premiumMutation = useMutation({
    mutationFn: () => toggleUserPremium(user.id, !user.isPremium),
    onSuccess: done(user.isPremium ? 'Premium removed' : 'Premium granted', true),
    onError: failed('Could not update premium'),
  });
  const verifyMutation = useMutation({
    mutationFn: () => verifyUserEmail(user.id),
    onSuccess: done('Email marked as verified', true),
    onError: failed('Could not verify the email'),
  });
  const deleteMutation = useMutation({
    mutationFn: () => deleteUser(user.id, deleteReason.trim()),
    onSuccess: done(`${user.email} deleted`, true),
    onError: failed('Could not delete the user'),
  });

  const busy =
    nicknameMutation.isPending ||
    roleMutation.isPending ||
    premiumMutation.isPending ||
    verifyMutation.isPending ||
    deleteMutation.isPending;

  return (
    <Modal
      open
      onClose={onClose}
      dismissible={!busy}
      size="lg"
      title={user.nickname ?? user.email}
      description={
        <span className="flex flex-wrap items-center gap-2">
          {user.nickname ? <span>{user.email}</span> : null}
          <Badge tone={ROLE_TONE[user.role]}>{titleCase(user.role)}</Badge>
          <span>Joined {formatDate(user.createdAt)}</span>
        </span>
      }
    >
      <div className="space-y-5">
        <Section title="Nickname" description="Shown to staff instead of the email.">
          <div className="flex gap-2">
            <Input
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
              maxLength={80}
              placeholder="No nickname"
              aria-label="Nickname"
            />
            <Button
              variant="secondary"
              loading={nicknameMutation.isPending}
              disabled={busy || nickname.trim() === (user.nickname ?? '')}
              onClick={() => nicknameMutation.mutate()}
            >
              Save
            </Button>
          </div>
        </Section>

        <Section title="Account" description="Email verification and premium status.">
          <div className="flex flex-wrap gap-2">
            {user.emailVerified ? (
              <Badge tone="mint" dot>
                Email verified
              </Badge>
            ) : (
              <Button size="sm" variant="secondary" loading={verifyMutation.isPending} disabled={busy} onClick={() => verifyMutation.mutate()}>
                <BadgeCheck className="h-4 w-4" />
                Mark email verified
              </Button>
            )}
            <Button
              size="sm"
              variant={user.isPremium ? 'secondary' : 'mint-soft'}
              loading={premiumMutation.isPending}
              disabled={busy}
              onClick={() => premiumMutation.mutate()}
            >
              <Crown className="h-4 w-4" />
              {user.isPremium ? 'Remove premium' : 'Grant premium'}
            </Button>
          </div>
        </Section>

        <Section title="Role" description={isSelf ? 'You cannot change your own role.' : 'Staff can run shops; admins manage everything.'}>
          <div className="grid gap-3 sm:grid-cols-[10rem_1fr_auto] sm:items-start">
            <Select value={role} onChange={(event) => setRole(event.target.value as UserRole)} disabled={isSelf || busy} aria-label="Role">
              {ROLES.map((item) => (
                <option key={item} value={item}>
                  {titleCase(item)}
                </option>
              ))}
            </Select>
            <Input
              value={roleReason}
              onChange={(event) => setRoleReason(event.target.value)}
              placeholder="Reason (recorded in the audit log)"
              aria-label="Reason for role change"
              disabled={isSelf || busy}
            />
            <Button
              loading={roleMutation.isPending}
              disabled={isSelf || busy || role === user.role || !roleReason.trim()}
              onClick={() => roleMutation.mutate()}
            >
              <Shield className="h-4 w-4" />
              Change
            </Button>
          </div>
        </Section>

        {isSelf ? null : (
          <Section title="Danger zone" description="Deleting removes the account's access. This cannot be undone here.">
            {confirmDelete ? (
              <div className="space-y-3 rounded-xl border border-danger/30 bg-danger/5 p-4">
                <Field label="Why are you deleting this account?" htmlFor="delete-reason">
                  <Textarea id="delete-reason" rows={2} value={deleteReason} onChange={(event) => setDeleteReason(event.target.value)} />
                </Field>
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setConfirmDelete(false)} disabled={busy}>
                    Keep account
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    loading={deleteMutation.isPending}
                    disabled={busy || !deleteReason.trim()}
                    onClick={() => deleteMutation.mutate()}
                  >
                    Delete permanently
                  </Button>
                </div>
              </div>
            ) : (
              <Button variant="danger-soft" size="sm" onClick={() => setConfirmDelete(true)} disabled={busy}>
                <Trash2 className="h-4 w-4" />
                Delete user
              </Button>
            )}
          </Section>
        )}
      </div>
    </Modal>
  );
}
