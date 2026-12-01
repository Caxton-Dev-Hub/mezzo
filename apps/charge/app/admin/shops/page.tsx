'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { AuthGuard } from '@/components/auth-guard';
import { Navbar } from '@/components/layout/navbar';
import { StaffAssignmentModal } from '@/components/staff-assignment-modal';
import { getShopsForAdmin, createShop, getShopStaff, removeStaffFromShop } from '@/lib/api-client';

function ShopsContent() {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [shopName, setShopName] = useState('');
  const [shopLocation, setShopLocation] = useState('');
  const [selectedShopId, setSelectedShopId] = useState<string | null>(null);
  const [showStaffModal, setShowStaffModal] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const queryClient = useQueryClient();

  const { data: shops, isLoading } = useQuery({
    queryKey: ['shops'],
    queryFn: getShopsForAdmin,
  });

  const createMutation = useMutation({
    mutationFn: () => createShop({ name: shopName, location: shopLocation }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shops'] });
      setShopName('');
      setShopLocation('');
      setShowCreateForm(false);
      setSuccess('Shop created successfully');
      setTimeout(() => setSuccess(''), 3000);
    },
    onError: (err: Error) => {
      setError(err.message || 'Failed to create shop');
    },
  });

  const handleCreateShop = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!shopName.trim()) {
      setError('Shop name is required');
      return;
    }
    if (!shopLocation.trim()) {
      setError('Shop location is required');
      return;
    }

    createMutation.mutate();
  };

  const handleOpenStaffModal = (shopId: string) => {
    setSelectedShopId(shopId);
    setShowStaffModal(true);
  };

  const currentShop = shops?.find((s) => s.id === selectedShopId);

  return (
    <div className="min-h-screen bg-ink">
      <Navbar />
      <main className="max-w-7xl mx-auto px-6 py-12">
        <div className="mb-8 flex justify-between items-start">
          <div>
            <h1 className="text-4xl font-display mb-2">Manage Shops</h1>
            <p className="text-fog">Create shops and assign staff members</p>
          </div>
          <button
            onClick={() => setShowCreateForm(!showCreateForm)}
            className="px-6 py-3 bg-mint text-white rounded-lg hover:bg-mint-deep transition-colors font-medium flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            New Shop
          </button>
        </div>

        {success && (
          <div className="mb-6 p-4 bg-mint/10 border border-mint/20 rounded-lg text-sm text-mint">
            ✓ {success}
          </div>
        )}

        {error && (
          <div className="mb-6 p-4 bg-seller/10 border border-seller/20 rounded-lg text-sm text-seller">
            {error}
          </div>
        )}

        {showCreateForm && (
          <div className="bg-surface rounded-2xl shadow-card p-8 mb-8">
            <h2 className="text-2xl font-display mb-6">Create New Shop</h2>
            <form onSubmit={handleCreateShop} className="space-y-4">
              <div>
                <label htmlFor="shop-name" className="block text-sm font-medium mb-2">
                  Shop Name
                </label>
                <input
                  id="shop-name"
                  type="text"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="e.g., Victoria Island Shop"
                  disabled={createMutation.isPending}
                  className="w-full px-4 py-3 bg-ink border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-mint"
                />
              </div>

              <div>
                <label htmlFor="shop-location" className="block text-sm font-medium mb-2">
                  Location
                </label>
                <input
                  id="shop-location"
                  type="text"
                  value={shopLocation}
                  onChange={(e) => setShopLocation(e.target.value)}
                  placeholder="e.g., 123 Main Street, Lagos VI"
                  disabled={createMutation.isPending}
                  className="w-full px-4 py-3 bg-ink border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-mint"
                />
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="flex-1 px-4 py-3 border border-line rounded-lg hover:bg-surface-2 transition-colors font-medium"
                  disabled={createMutation.isPending}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="flex-1 px-4 py-3 bg-mint text-white rounded-lg hover:bg-mint-deep transition-colors font-medium disabled:opacity-50"
                >
                  {createMutation.isPending ? 'Creating...' : 'Create Shop'}
                </button>
              </div>
            </form>
          </div>
        )}

        <div className="space-y-4">
          {isLoading ? (
            <div className="text-center py-12 text-fog">Loading shops...</div>
          ) : shops && shops.length > 0 ? (
            shops.map((shop) => (
              <ShopCard
                key={shop.id}
                shop={shop}
                onOpenStaffModal={handleOpenStaffModal}
              />
            ))
          ) : (
            <div className="bg-surface rounded-2xl shadow-card p-12 text-center text-fog">
              <p>No shops yet. Create one to get started.</p>
            </div>
          )}
        </div>
      </main>

      {currentShop && (
        <StaffAssignmentModal
          isOpen={showStaffModal}
          shopId={currentShop.id}
          shopName={currentShop.name}
          onClose={() => {
            setShowStaffModal(false);
            setSelectedShopId(null);
          }}
        />
      )}
    </div>
  );
}

interface ShopCardProps {
  shop: {
    id: string;
    name: string;
    location: string;
    createdAt: string;
  };
  onOpenStaffModal: (shopId: string) => void;
}

function ShopCard({ shop, onOpenStaffModal }: ShopCardProps) {
  const queryClient = useQueryClient();
  const [removeSuccess, setRemoveSuccess] = useState('');

  const { data: staff, isLoading: staffLoading } = useQuery({
    queryKey: ['shop-staff', shop.id],
    queryFn: () => getShopStaff(shop.id),
  });

  const removeMutation = useMutation({
    mutationFn: (userId: string) => removeStaffFromShop(shop.id, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shop-staff', shop.id] });
      setRemoveSuccess('Staff removed successfully');
      setTimeout(() => setRemoveSuccess(''), 3000);
    },
  });

  return (
    <div className="bg-surface rounded-2xl shadow-card p-6">
      <div className="mb-4">
        <h3 className="text-2xl font-display text-vellum">{shop.name}</h3>
        <p className="text-sm text-fog mt-1">{shop.location}</p>
        <p className="text-xs text-mute mt-2">
          Created: {new Date(shop.createdAt).toLocaleDateString()}
        </p>
      </div>

      {removeSuccess && (
        <div className="mb-4 p-3 bg-mint/10 border border-mint/20 rounded-lg text-sm text-mint">
          ✓ {removeSuccess}
        </div>
      )}

      <div className="mb-4">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-sm font-medium text-vellum">Assigned Staff</h4>
          <button
            onClick={() => onOpenStaffModal(shop.id)}
            className="px-3 py-1.5 bg-mint text-white rounded-lg hover:bg-mint-deep transition-colors font-medium text-sm flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Assign
          </button>
        </div>

        {staffLoading ? (
          <div className="text-sm text-fog">Loading staff...</div>
        ) : staff && staff.length > 0 ? (
          <div className="space-y-2">
            {staff.map((assignment) => (
              <div
                key={assignment.id}
                className="flex items-center justify-between p-3 bg-ink rounded-lg border border-line"
              >
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-vellum truncate">
                    {assignment.userEmail}
                  </div>
                  <div className="text-xs text-fog mt-0.5">
                    Assigned: {new Date(assignment.assignedAt).toLocaleDateString()}
                  </div>
                </div>
                <button
                  onClick={() => removeMutation.mutate(assignment.userId)}
                  disabled={removeMutation.isPending}
                  className="ml-3 p-2 text-seller hover:bg-seller/10 rounded-lg transition-colors disabled:opacity-50"
                  aria-label="Remove staff"
                  title="Remove staff"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-sm text-fog p-3 bg-ink rounded-lg border border-line">
            No staff assigned yet
          </div>
        )}
      </div>
    </div>
  );
}

export default function ShopsPage() {
  return (
    <AuthGuard requireAdmin>
      <ShopsContent />
    </AuthGuard>
  );
}
