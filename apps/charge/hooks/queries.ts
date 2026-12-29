'use client';

import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { checkoutSchema } from '@mezzo/shared-types';
import {
  getAvailablePowerbanks,
  getCustomer,
  getDeviceChargingPrices,
  getPublicPricing,
  getRentals,
  getShopDirectory,
  getShops,
  getWalletActivity,
  getWalletBalance,
  searchUsers,
  type UserRole,
} from '@/lib/api-client';
import { shortRef } from '@/lib/utils';

export const queryKeys = {
  pricing: ['pricing', 'public'] as const,
  adminPricing: ['pricing', 'admin'] as const,
  rentals: ['rentals'] as const,
  rentalRequirements: ['rental-requirements'] as const,
  customer: (userId: string) => ['customers', userId] as const,
  rental: (id: string) => ['rentals', id] as const,
  unreturnedRentals: ['rentals', 'unreturned'] as const,
  wallet: ['wallet', 'balance'] as const,
  walletActivity: ['wallet', 'activity'] as const,
  availablePowerbanks: (shopId?: string) => ['powerbanks', 'available', shopId ?? 'all'] as const,
  powerbanks: ['powerbanks', 'all'] as const,
  shops: ['shops'] as const,
  shopDirectory: ['shops', 'directory'] as const,
  shopStaff: (shopId: string) => ['shops', shopId, 'staff'] as const,
  verifications: (status: string) => ['verifications', status] as const,
  users: ['users'] as const,
  userSearch: (query: string, role: UserRole = 'USER') => ['users', 'search', role, query] as const,
  accessories: ['accessories'] as const,
  profile: ['profile'] as const,
  me: ['users', 'me'] as const,
  referral: ['users', 'me', 'referral'] as const,
  dashboard: ['admin-dashboard'] as const,
  deviceCharging: ['device-charging'] as const,
  deviceChargingPrices: ['device-charging', 'prices'] as const,
  deviceChargingPayments: (view: 'own' | 'shop') => ['device-charging', 'payments', view] as const,
  staffCash: ['staff-cash'] as const,
  ownStaffCash: ['staff-cash', 'me'] as const,
  staffCashDetail: (staffId: string) => ['staff-cash', staffId] as const,
};

export function usePricing() {
  return useQuery({ queryKey: queryKeys.pricing, queryFn: getPublicPricing, staleTime: 5 * 60_000 });
}

export function useDeviceChargingPrices() {
  return useQuery({ queryKey: queryKeys.deviceChargingPrices, queryFn: getDeviceChargingPrices });
}

export function useRentals(enabled = true) {
  return useQuery({ queryKey: queryKeys.rentals, queryFn: getRentals, enabled });
}

export function useWalletBalance() {
  return useQuery({ queryKey: queryKeys.wallet, queryFn: getWalletBalance });
}

export function useWalletActivity() {
  return useQuery({ queryKey: queryKeys.walletActivity, queryFn: getWalletActivity });
}

export function useAvailablePowerbanks(shopId?: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.availablePowerbanks(shopId),
    queryFn: () => getAvailablePowerbanks(shopId),
    enabled,
    refetchInterval: 30_000,
  });
}

export function useShops(enabled = true) {
  return useQuery({ queryKey: queryKeys.shops, queryFn: getShops, enabled, staleTime: 5 * 60_000 });
}

export function useShopDirectory() {
  const { data } = useQuery({ queryKey: queryKeys.shopDirectory, queryFn: getShopDirectory, staleTime: 10 * 60_000 });
  const shopName = useCallback(
    (shopId: string): string => {
      const shop = data?.find((item) => item.id === shopId);
      return shop ? shop.name : `Station ${shortRef(shopId).slice(0, 4)}`;
    },
    [data],
  );
  const shopLocation = useCallback(
    (shopId: string): string | null => data?.find((item) => item.id === shopId)?.location ?? null,
    [data],
  );
  return { shops: data ?? [], shopName, shopLocation };
}

export function useCustomer(userId: string | null) {
  return useQuery({
    queryKey: queryKeys.customer(userId ?? ''),
    queryFn: () => getCustomer(userId ?? ''),
    enabled: userId !== null,
  });
}

export function useCustomerByEmail(email: string) {
  const address = email.trim().toLowerCase();
  const enabled = checkoutSchema.shape.customerEmail.safeParse(address).success;
  const { data, isSuccess } = useQuery({
    queryKey: queryKeys.userSearch(address),
    queryFn: () => searchUsers(address),
    enabled,
    staleTime: 60_000,
  });
  const customerId = data?.find((user) => user.email.toLowerCase() === address)?.id ?? null;
  return { customerId, notFound: enabled && isSuccess && customerId === null };
}

export function useInvalidateRentalData() {
  const queryClient = useQueryClient();
  return useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.rentals }),
        queryClient.invalidateQueries({ queryKey: ['powerbanks'] }),
        queryClient.invalidateQueries({ queryKey: ['wallet'] }),
      ]),
    [queryClient],
  );
}
