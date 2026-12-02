'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AuthGuard } from '@/components/auth-guard';
import { Navbar } from '@/components/layout/navbar';
import {
  getUsers,
  updateUserRole,
  verifyUserEmail,
  toggleUserPremium,
  deleteUser,
  updateUserNickname,
  UpdateUserRoleRequest,
} from '@/lib/api-client';
import { Check, X, Star, Trash2, Shield, Search } from 'lucide-react';

type UserRole = 'USER' | 'ADMIN' | 'STAFF' | 'ARBITER';

interface ChangeRoleModalProps {
  isOpen: boolean;
  userEmail: string;
  currentRole: UserRole;
  onClose: () => void;
  onConfirm: (role: UserRole, reason: string) => void;
  isPending: boolean;
}

function ChangeRoleModal({
  isOpen,
  userEmail,
  currentRole,
  onClose,
  onConfirm,
  isPending,
}: ChangeRoleModalProps) {
  const [selectedRole, setSelectedRole] = useState<UserRole>(currentRole);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!reason.trim()) {
      setError('Please provide a reason for this change');
      return;
    }

    if (selectedRole === currentRole) {
      setError('Please select a different role');
      return;
    }

    onConfirm(selectedRole, reason);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="bg-surface rounded-2xl shadow-float max-w-md w-full mx-4 overflow-hidden">
        <div className="flex items-center justify-between p-6 border-b border-line">
          <h2 className="text-2xl font-display">Change User Role</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-ink rounded-lg transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6">
          <div className="mb-4">
            <p className="text-sm text-fog mb-2">User: {userEmail}</p>
            <p className="text-sm text-fog">Current role: {currentRole}</p>
          </div>

          <div className="mb-4">
            <label htmlFor="role-select" className="block text-sm font-medium mb-2">
              New Role
            </label>
            <select
              id="role-select"
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value as UserRole)}
              disabled={isPending}
              className="w-full px-4 py-3 bg-ink border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-mint focus:border-transparent"
            >
              <option value="USER">USER</option>
              <option value="STAFF">STAFF</option>
              <option value="ADMIN">ADMIN</option>
              <option value="ARBITER">ARBITER</option>
            </select>
          </div>

          <div className="mb-6">
            <label htmlFor="reason" className="block text-sm font-medium mb-2">
              Reason
            </label>
            <textarea
              id="reason"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setError('');
              }}
              disabled={isPending}
              rows={3}
              placeholder="Explain why this role change is necessary..."
              className="w-full px-4 py-3 bg-ink border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-mint focus:border-transparent resize-none"
            />
          </div>

          {error && (
            <div className="mb-4 p-3 bg-danger/10 border border-danger/20 rounded-lg text-sm text-danger">
              {error}
            </div>
          )}

          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-6 py-3 border border-line rounded-lg hover:bg-ink transition-colors font-medium"
              disabled={isPending}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="flex-1 px-6 py-3 bg-mint text-white rounded-lg hover:bg-mint-deep transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPending ? 'Updating...' : 'Update Role'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface DeleteUserModalProps {
  isOpen: boolean;
  userEmail: string;
  onClose: () => void;
  onConfirm: (reason: string) => void;
  isPending: boolean;
}

function DeleteUserModal({
  isOpen,
  userEmail,
  onClose,
  onConfirm,
  isPending,
}: DeleteUserModalProps) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!reason.trim()) {
      setError('Please provide a reason for deletion');
      return;
    }

    onConfirm(reason);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="bg-surface rounded-2xl shadow-float max-w-md w-full mx-4 overflow-hidden">
        <div className="flex items-center justify-between p-6 border-b border-line">
          <h2 className="text-2xl font-display text-danger">Delete User</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-ink rounded-lg transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6">
          <div className="mb-4">
            <p className="text-sm text-fog mb-2">User: {userEmail}</p>
            <p className="text-sm text-danger">
              Warning: This action will delete or suspend the user account.
            </p>
          </div>

          <div className="mb-6">
            <label htmlFor="delete-reason" className="block text-sm font-medium mb-2">
              Reason for Deletion
            </label>
            <textarea
              id="delete-reason"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setError('');
              }}
              disabled={isPending}
              rows={3}
              placeholder="Explain why this user is being deleted..."
              className="w-full px-4 py-3 bg-ink border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-danger focus:border-transparent resize-none"
            />
          </div>

          {error && (
            <div className="mb-4 p-3 bg-danger/10 border border-danger/20 rounded-lg text-sm text-danger">
              {error}
            </div>
          )}

          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-6 py-3 border border-line rounded-lg hover:bg-ink transition-colors font-medium"
              disabled={isPending}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="flex-1 px-6 py-3 bg-danger text-white rounded-lg hover:bg-danger-deep transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPending ? 'Deleting...' : 'Delete User'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function AdminUsersContent() {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRole | 'ALL'>('ALL');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [editingNickname, setEditingNickname] = useState<{ userId: string; value: string } | null>(null);
  
  const [changeRoleModal, setChangeRoleModal] = useState<{
    isOpen: boolean;
    userId: string;
    userEmail: string;
    currentRole: UserRole;
  }>({
    isOpen: false,
    userId: '',
    userEmail: '',
    currentRole: 'USER',
  });

  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    userId: string;
    userEmail: string;
  }>({
    isOpen: false,
    userId: '',
    userEmail: '',
  });

  const { data: users, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-users'],
    queryFn: getUsers,
  });

  const updateRoleMutation = useMutation({
    mutationFn: ({ userId, data }: { userId: string; data: UpdateUserRoleRequest }) =>
      updateUserRole(userId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setChangeRoleModal({ isOpen: false, userId: '', userEmail: '', currentRole: 'USER' });
      setToast({ message: 'User role updated successfully', type: 'success' });
      void setTimeout(() => setToast(null), 3000);
    },
    onError: (err: Error) => {
      setToast({ message: err.message || 'Failed to update role', type: 'error' });
      void setTimeout(() => setToast(null), 3000);
    },
  });

  const verifyEmailMutation = useMutation({
    mutationFn: (userId: string) => verifyUserEmail(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setToast({ message: 'Email verified successfully', type: 'success' });
      void setTimeout(() => setToast(null), 3000);
    },
    onError: (err: Error) => {
      setToast({ message: err.message || 'Failed to verify email', type: 'error' });
      void setTimeout(() => setToast(null), 3000);
    },
  });

  const togglePremiumMutation = useMutation({
    mutationFn: ({ userId, isPremium }: { userId: string; isPremium: boolean }) =>
      toggleUserPremium(userId, isPremium),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setToast({ message: 'Premium status updated successfully', type: 'success' });
      void setTimeout(() => setToast(null), 3000);
    },
    onError: (err: Error) => {
      setToast({ message: err.message || 'Failed to update premium status', type: 'error' });
      void setTimeout(() => setToast(null), 3000);
    },
  });

  const deleteUserMutation = useMutation({
    mutationFn: ({ userId, reason }: { userId: string; reason: string }) =>
      deleteUser(userId, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setDeleteModal({ isOpen: false, userId: '', userEmail: '' });
      setToast({ message: 'User deleted successfully', type: 'success' });
      void setTimeout(() => setToast(null), 3000);
    },
    onError: (err: Error) => {
      setToast({ message: err.message || 'Failed to delete user', type: 'error' });
      void setTimeout(() => setToast(null), 3000);
    },
  });

  const updateNicknameMutation = useMutation({
    mutationFn: ({ userId, nickname }: { userId: string; nickname: string | null }) =>
      updateUserNickname(userId, nickname),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setEditingNickname(null);
      setToast({ message: 'Nickname updated successfully', type: 'success' });
      void setTimeout(() => setToast(null), 3000);
    },
    onError: (err: Error) => {
      setToast({ message: err.message || 'Failed to update nickname', type: 'error' });
      void setTimeout(() => setToast(null), 3000);
    },
  });

  const filteredUsers = users
    ?.filter((user) => {
      const matchesSearch = user.email.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesRole = roleFilter === 'ALL' || user.role === roleFilter;
      return matchesSearch && matchesRole;
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const getRoleBadgeColor = (role: UserRole) => {
    switch (role) {
      case 'ADMIN':
        return 'bg-mint/20 text-mint';
      case 'STAFF':
        return 'bg-blue-500/20 text-blue-400';
      case 'ARBITER':
        return 'bg-purple-500/20 text-purple-400';
      default:
        return 'bg-fog/20 text-fog';
    }
  };

  if (error) {
    return (
      <div className="min-h-screen bg-ink">
        <Navbar />
        <main className="max-w-7xl mx-auto px-6 py-12">
          <div className="bg-surface rounded-xl p-12 text-center shadow-card">
            <p className="text-danger mb-4">{(error as Error).message || 'Failed to load users'}</p>
            <button
              onClick={() => refetch()}
              className="px-6 py-3 bg-mint text-white rounded-lg hover:bg-mint-deep transition-colors font-medium"
            >
              Retry
            </button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ink">
      <Navbar />
      <main className="max-w-7xl mx-auto px-6 py-12">
        <div className="mb-8">
          <h1 className="text-4xl font-display mb-2">User Management</h1>
          <p className="text-fog">Manage user accounts, roles, and permissions</p>
        </div>

        {/* Toast Notifications */}
        {toast && (
          <div
            className={`fixed top-4 right-4 z-50 p-4 rounded-lg shadow-float ${
              toast.type === 'success'
                ? 'bg-mint text-white'
                : 'bg-danger text-white'
            }`}
          >
            {toast.message}
          </div>
        )}

        {/* Search and Filter */}
        <div className="mb-6 flex flex-col md:flex-row gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-fog" />
            <input
              type="text"
              placeholder="Search by email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3 bg-surface border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-mint focus:border-transparent"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as UserRole | 'ALL')}
            className="px-4 py-3 bg-surface border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-mint focus:border-transparent"
          >
            <option value="ALL">All Roles</option>
            <option value="USER">USER</option>
            <option value="STAFF">STAFF</option>
            <option value="ADMIN">ADMIN</option>
            <option value="ARBITER">ARBITER</option>
          </select>
        </div>

        {/* User List */}
        {isLoading ? (
          <div className="bg-surface rounded-xl p-12 text-center shadow-card">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-mint mb-4"></div>
            <p className="text-fog">Loading users...</p>
          </div>
        ) : filteredUsers && filteredUsers.length > 0 ? (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block bg-surface rounded-xl shadow-card overflow-hidden">
              <table className="w-full">
                <thead className="bg-ink border-b border-line">
                  <tr>
                    <th className="text-left px-6 py-4 text-sm font-medium text-fog">Email</th>
                    <th className="text-left px-6 py-4 text-sm font-medium text-fog">Nickname</th>
                    <th className="text-left px-6 py-4 text-sm font-medium text-fog">Role</th>
                    <th className="text-left px-6 py-4 text-sm font-medium text-fog">Status</th>
                    <th className="text-left px-6 py-4 text-sm font-medium text-fog">Premium</th>
                    <th className="text-left px-6 py-4 text-sm font-medium text-fog">Created</th>
                    <th className="text-right px-6 py-4 text-sm font-medium text-fog">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filteredUsers.map((user) => (
                    <tr key={user.id} className="hover:bg-ink/50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          {user.avatarUrl ? (
                            <img
                              src={user.avatarUrl}
                              alt={user.email}
                              className="w-8 h-8 rounded-full object-cover border-2 border-line"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-mint/20 flex items-center justify-center text-mint font-medium text-sm">
                              {user.email[0].toUpperCase()}
                            </div>
                          )}
                          <span className="font-medium">{user.email}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        {editingNickname?.userId === user.id ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={editingNickname.value}
                              onChange={(e) =>
                                setEditingNickname({ userId: user.id, value: e.target.value })
                              }
                              maxLength={80}
                              className="px-2 py-1 text-sm bg-ink border border-line rounded focus:outline-none focus:ring-2 focus:ring-mint focus:border-transparent"
                              autoFocus
                            />
                            <button
                              onClick={() =>
                                updateNicknameMutation.mutate({
                                  userId: user.id,
                                  nickname: editingNickname.value || null,
                                })
                              }
                              disabled={updateNicknameMutation.isPending}
                              className="px-2 py-1 text-xs bg-mint text-white rounded hover:bg-mint-deep transition-colors disabled:opacity-50"
                            >
                              Save
                            </button>
                            <button
                              onClick={() => setEditingNickname(null)}
                              disabled={updateNicknameMutation.isPending}
                              className="px-2 py-1 text-xs bg-ink border border-line rounded hover:bg-surface transition-colors"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() =>
                              setEditingNickname({ userId: user.id, value: user.nickname || '' })
                            }
                            className="text-sm text-left hover:text-mint transition-colors"
                          >
                            {user.nickname || <span className="text-fog italic">Add nickname</span>}
                          </button>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium ${getRoleBadgeColor(
                            user.role
                          )}`}
                        >
                          <Shield className="w-3 h-3" />
                          {user.role}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        {user.emailVerified ? (
                          <span className="inline-flex items-center gap-1 text-sm text-mint">
                            <Check className="w-4 h-4" />
                            Verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-sm text-fog">
                            <X className="w-4 h-4" />
                            Unverified
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        {user.isPremium && (
                          <span className="inline-flex items-center gap-1 text-sm text-yellow-400">
                            <Star className="w-4 h-4 fill-current" />
                            Premium
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-sm text-fog">
                        {new Date(user.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() =>
                              setChangeRoleModal({
                                isOpen: true,
                                userId: user.id,
                                userEmail: user.email,
                                currentRole: user.role,
                              })
                            }
                            className="px-3 py-1.5 text-xs bg-ink border border-line rounded-lg hover:bg-surface transition-colors"
                            title="Change Role"
                          >
                            Role
                          </button>
                          <button
                            onClick={() => verifyEmailMutation.mutate(user.id)}
                            disabled={user.emailVerified || verifyEmailMutation.isPending}
                            className="px-3 py-1.5 text-xs bg-mint text-white rounded-lg hover:bg-mint-deep transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            title={user.emailVerified ? 'Already Verified' : 'Verify Email'}
                          >
                            {user.emailVerified ? '✓' : 'Verify'}
                          </button>
                          <button
                            onClick={() =>
                              togglePremiumMutation.mutate({
                                userId: user.id,
                                isPremium: !user.isPremium,
                              })
                            }
                            disabled={togglePremiumMutation.isPending}
                            className={`px-3 py-1.5 text-xs rounded-lg transition-colors ${
                              user.isPremium
                                ? 'bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30'
                                : 'bg-ink border border-line hover:bg-surface'
                            }`}
                            title={user.isPremium ? 'Remove Premium' : 'Add Premium'}
                          >
                            ⭐
                          </button>
                          <button
                            onClick={() =>
                              setDeleteModal({
                                isOpen: true,
                                userId: user.id,
                                userEmail: user.email,
                              })
                            }
                            className="px-3 py-1.5 text-xs bg-danger/10 text-danger rounded-lg hover:bg-danger/20 transition-colors"
                            title="Delete User"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden space-y-4">
              {filteredUsers.map((user) => (
                <div key={user.id} className="bg-surface rounded-xl p-6 shadow-card">
                  <div className="flex items-start gap-3 mb-4">
                    {user.avatarUrl ? (
                      <img
                        src={user.avatarUrl}
                        alt={user.email}
                        className="w-12 h-12 rounded-full object-cover border-2 border-line"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-mint/20 flex items-center justify-center text-mint font-medium">
                        {user.email[0].toUpperCase()}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <h3 className="font-medium truncate">{user.email}</h3>
                      {user.nickname && (
                        <p className="text-sm text-fog truncate">{user.nickname}</p>
                      )}
                      <div className="flex items-center gap-2 mt-1">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${getRoleBadgeColor(
                            user.role
                          )}`}
                        >
                          <Shield className="w-3 h-3" />
                          {user.role}
                        </span>
                        {user.isPremium && (
                          <span className="inline-flex items-center gap-1 text-xs text-yellow-400">
                            <Star className="w-3 h-3 fill-current" />
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 text-sm mb-4">
                    <div className="flex justify-between">
                      <span className="text-fog">Status:</span>
                      {user.emailVerified ? (
                        <span className="inline-flex items-center gap-1 text-mint">
                          <Check className="w-4 h-4" />
                          Verified
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-fog">
                          <X className="w-4 h-4" />
                          Unverified
                        </span>
                      )}
                    </div>
                    <div className="flex justify-between">
                      <span className="text-fog">Created:</span>
                      <span>{new Date(user.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() =>
                        setChangeRoleModal({
                          isOpen: true,
                          userId: user.id,
                          userEmail: user.email,
                          currentRole: user.role,
                        })
                      }
                      className="px-3 py-2 text-sm bg-ink border border-line rounded-lg hover:bg-surface transition-colors"
                    >
                      Change Role
                    </button>
                    <button
                      onClick={() => verifyEmailMutation.mutate(user.id)}
                      disabled={user.emailVerified || verifyEmailMutation.isPending}
                      className="px-3 py-2 text-sm bg-mint text-white rounded-lg hover:bg-mint-deep transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {user.emailVerified ? 'Verified ✓' : 'Verify Email'}
                    </button>
                    <button
                      onClick={() =>
                        togglePremiumMutation.mutate({
                          userId: user.id,
                          isPremium: !user.isPremium,
                        })
                      }
                      disabled={togglePremiumMutation.isPending}
                      className={`px-3 py-2 text-sm rounded-lg transition-colors ${
                        user.isPremium
                          ? 'bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30'
                          : 'bg-ink border border-line hover:bg-surface'
                      }`}
                    >
                      {user.isPremium ? 'Remove Premium ⭐' : 'Add Premium ⭐'}
                    </button>
                    <button
                      onClick={() =>
                        setDeleteModal({
                          isOpen: true,
                          userId: user.id,
                          userEmail: user.email,
                        })
                      }
                      className="px-3 py-2 text-sm bg-danger/10 text-danger rounded-lg hover:bg-danger/20 transition-colors flex items-center justify-center gap-2"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="bg-surface rounded-xl p-12 text-center text-fog shadow-card">
            No users match your search
          </div>
        )}

        {/* Modals */}
        <ChangeRoleModal
          isOpen={changeRoleModal.isOpen}
          userEmail={changeRoleModal.userEmail}
          currentRole={changeRoleModal.currentRole}
          onClose={() =>
            setChangeRoleModal({ isOpen: false, userId: '', userEmail: '', currentRole: 'USER' })
          }
          onConfirm={(role, reason) =>
            updateRoleMutation.mutate({
              userId: changeRoleModal.userId,
              data: { role, reason },
            })
          }
          isPending={updateRoleMutation.isPending}
        />

        <DeleteUserModal
          isOpen={deleteModal.isOpen}
          userEmail={deleteModal.userEmail}
          onClose={() => setDeleteModal({ isOpen: false, userId: '', userEmail: '' })}
          onConfirm={(reason) =>
            deleteUserMutation.mutate({ userId: deleteModal.userId, reason })
          }
          isPending={deleteUserMutation.isPending}
        />
      </main>
    </div>
  );
}

export default function AdminUsersPage() {
  return (
    <AuthGuard requireAdmin>
      <AdminUsersContent />
    </AuthGuard>
  );
}
