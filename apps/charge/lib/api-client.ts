import { useAuthStore } from './auth';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export class ApiError extends Error {
  constructor(
    public status: number,
    public statusText: string,
    message: string,
    public code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function fetchApi<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = useAuthStore.getState().token;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (response.status === 401) {
    useAuthStore.getState().clearAuth();
    throw new ApiError(401, 'Unauthorized', 'Session expired. Please log in again.');
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ message: response.statusText }));
    console.log('[API Error]', { status: response.status, errorData }); // Debug log
    throw new ApiError(
      response.status,
      response.statusText,
      errorData.message || `Request failed: ${response.statusText}`,
      errorData.code,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json();
}

import type {
  LoginDto,
  LoginResponse,
  RegisterDto,
  RegisterResponse,
  VerifyEmailDto,
  ResendVerificationDto,
  GoogleLoginDto,
  ResendPhoneVerificationDto,
  VerifyPhoneDto,
} from '@mezzo/shared-types';

export async function login(data: LoginDto): Promise<LoginResponse> {
  return fetchApi<LoginResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function googleLoginRequest(dto: GoogleLoginDto): Promise<LoginResponse> {
  return fetchApi<LoginResponse>('/auth/google', {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}

export async function register(data: RegisterDto): Promise<RegisterResponse> {
  return fetchApi<RegisterResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function verifyEmail(data: VerifyEmailDto): Promise<void> {
  return fetchApi<void>('/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function resendVerification(data: ResendVerificationDto): Promise<void> {
  return fetchApi<void>('/auth/resend-verification', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function resendPhoneVerification(data: ResendPhoneVerificationDto): Promise<void> {
  return fetchApi<void>('/auth/phone/resend', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function verifyPhone(data: VerifyPhoneDto): Promise<void> {
  return fetchApi<void>('/auth/phone/verify', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export interface ShopResponse {
  id: string;
  name: string;
  location: string;
  createdAt: string;
}

export async function getShops(): Promise<ShopResponse[]> {
  return fetchApi<ShopResponse[]>('/shops');
}

export interface RentalResponse {
  id: string;
  powerbankId: string;
  userId: string;
  shopId: string;
  startedAt: string;
  dueAt: string;
  returnedAt: string | null;
  status: 'ACTIVE' | 'RETURNED' | 'OVERDUE' | 'UNRETURNED';
  baseChargeAmount: string;
  baseChargeCurrency: string;
  totalChargedAmount: string;
  totalChargedCurrency: string;
}

export interface RentalListResponse {
  rentals: RentalResponse[];
}

export async function getRentals(): Promise<RentalListResponse> {
  return fetchApi<RentalListResponse>('/rentals');
}

export async function getRental(id: string): Promise<RentalResponse> {
  return fetchApi<RentalResponse>(`/rentals/${id}`);
}

export interface CheckoutRequest {
  powerbankId: string;
  shopId: string;
  customerEmail: string;
}

export interface CheckoutResponse {
  rental: RentalResponse;
}

export async function checkout(data: CheckoutRequest): Promise<CheckoutResponse> {
  return fetchApi<CheckoutResponse>('/rentals/checkout', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function checkin(rentalId: string): Promise<RentalResponse> {
  return fetchApi<RentalResponse>(`/rentals/${rentalId}/checkin`, {
    method: 'POST',
  });
}

export interface SubmitVerificationRequest {
  fullName: string;
  phoneNumber: string;
  photoStorageKey: string;
}

export interface VerificationResponse {
  id: string;
  userId: string;
  fullName: string;
  phoneNumber: string;
  photoStorageKey: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  submittedAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
  reviewNotes: string | null;
}

export async function submitVerification(
  data: SubmitVerificationRequest,
): Promise<VerificationResponse> {
  return fetchApi<VerificationResponse>('/shops/verifications', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function getVerifications(status?: string): Promise<VerificationResponse[]> {
  const query = status ? `?status=${status}` : '';
  return fetchApi<VerificationResponse[]>(`/shops/verifications${query}`);
}

export async function getVerification(id: string): Promise<VerificationResponse> {
  return fetchApi<VerificationResponse>(`/shops/verifications/${id}`);
}

export interface ReviewVerificationRequest {
  notes?: string;
}

export async function approveVerification(
  id: string,
  data: ReviewVerificationRequest,
): Promise<VerificationResponse> {
  return fetchApi<VerificationResponse>(`/shops/verifications/${id}/approve`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function rejectVerification(
  id: string,
  data: ReviewVerificationRequest,
): Promise<VerificationResponse> {
  return fetchApi<VerificationResponse>(`/shops/verifications/${id}/reject`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export interface AccessoryResponse {
  id: string;
  shopId: string;
  name: string;
  priceAmount: string;
  priceCurrency: string;
  stockLevel: number;
  createdAt: string;
  updatedAt: string;
}

export interface AccessoryListResponse {
  items: AccessoryResponse[];
}

export async function getAccessories(shopId?: string): Promise<AccessoryListResponse> {
  const query = shopId ? `?shopId=${shopId}` : '';
  return fetchApi<AccessoryListResponse>(`/accessories${query}`);
}

export interface RecordSaleRequest {
  accessoryId: string;
  quantity: number;
}

export interface SaleResponse {
  id: string;
  accessoryId: string;
  soldBy: string;
  quantity: number;
  totalAmount: string;
  totalCurrency: string;
  soldAt: string;
}

export async function recordSale(data: RecordSaleRequest): Promise<SaleResponse> {
  return fetchApi<SaleResponse>('/accessories/sales', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export interface SaleListResponse {
  items: SaleResponse[];
}

export async function getSales(): Promise<SaleListResponse> {
  return fetchApi<SaleListResponse>('/accessories/sales');
}

export async function getPresignedUploadUrl(filename: string, contentType: string): Promise<{ uploadUrl: string; storageKey: string }> {
  return fetchApi<{ uploadUrl: string; storageKey: string }>('/evidence/presigned-upload', {
    method: 'POST',
    body: JSON.stringify({ filename, contentType }),
  });
}

export async function uploadFile(file: File): Promise<string> {
  const { uploadUrl, storageKey } = await getPresignedUploadUrl(file.name, file.type);
  
  await fetch(uploadUrl, {
    method: 'PUT',
    body: file,
    headers: {
      'Content-Type': file.type,
    },
  });

  return storageKey;
}

export interface WalletBalanceResponse {
  available: {
    amount: string;
    currency: string;
  };
  pending: {
    amount: string;
    currency: string;
  };
  heldInEscrow: {
    amount: string;
    currency: string;
  };
}

export async function getWalletBalance(): Promise<WalletBalanceResponse> {
  return fetchApi<WalletBalanceResponse>('/wallet');
}

export interface WalletActivityResponse {
  id: string;
  kind: 'WALLET_TOPUP' | 'ESCROW_FUNDING' | 'ESCROW_RELEASE' | 'ESCROW_REFUND' | 'DISPUTE_RESOLUTION' | 'PAYOUT' | 'PAYOUT_REVERSAL' | 'OTHER';
  direction: 'IN' | 'OUT';
  amount: {
    amount: string;
    currency: string;
  };
  escrowId: string | null;
  occurredAt: Date;
}

export async function getWalletActivity(): Promise<WalletActivityResponse[]> {
  return fetchApi<WalletActivityResponse[]>('/wallet/activity');
}

export interface FundWalletRequest {
  amountKobo: number;
}

export interface FundWalletResponse {
  authorizationUrl: string;
  reference: string;
}

export async function fundWallet(data: FundWalletRequest): Promise<FundWalletResponse> {
  return fetchApi<FundWalletResponse>('/wallet/fund', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

// Shop Management
export interface ShopListResponse {
  id: string;
  name: string;
  location: string;
  createdAt: string;
}

export interface CreateShopRequest {
  name: string;
  location: string;
}

export async function getShopsForAdmin(): Promise<ShopListResponse[]> {
  return fetchApi<ShopListResponse[]>('/shops');
}

export async function createShop(data: CreateShopRequest): Promise<ShopListResponse> {
  return fetchApi<ShopListResponse>('/shops', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export interface StaffAssignment {
  id: string;
  shopId: string;
  userId: string;
  userEmail: string;
  assignedAt: string;
}

export async function getShopStaff(shopId: string): Promise<StaffAssignment[]> {
  return fetchApi<StaffAssignment[]>(`/shops/${shopId}/staff`);
}

export async function assignStaffToShop(shopId: string, userId: string): Promise<StaffAssignment> {
  return fetchApi<StaffAssignment>(`/shops/${shopId}/staff`, {
    method: 'POST',
    body: JSON.stringify({ userId }),
  });
}

export async function removeStaffFromShop(shopId: string, userId: string): Promise<void> {
  return fetchApi<void>(`/shops/${shopId}/staff/${userId}`, {
    method: 'DELETE',
  });
}

export interface UserListResponse {
  id: string;
  email: string;
  role: 'USER' | 'ADMIN' | 'STAFF' | 'ARBITER';
  emailVerified: boolean;
  isPremium: boolean;
  createdAt: string;
  avatarUrl: string | null;
  nickname?: string | null;
}

export async function getUsers(): Promise<UserListResponse[]> {
  return fetchApi<UserListResponse[]>('/users');
}

export interface UpdateUserRoleRequest {
  role: 'USER' | 'ADMIN' | 'STAFF' | 'ARBITER';
  reason: string;
}

export interface UpdateUserRoleResponse {
  before: 'USER' | 'ADMIN' | 'STAFF' | 'ARBITER';
  after: 'USER' | 'ADMIN' | 'STAFF' | 'ARBITER';
}

export async function updateUserRole(userId: string, data: UpdateUserRoleRequest): Promise<UpdateUserRoleResponse> {
  return fetchApi<UpdateUserRoleResponse>(`/admin/users/${userId}/role`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export async function verifyUserEmail(userId: string): Promise<{ emailVerifiedAt: Date }> {
  return fetchApi<{ emailVerifiedAt: Date }>(`/admin/users/${userId}/verify-email`, {
    method: 'PATCH',
  });
}

export async function toggleUserPremium(userId: string, isPremium: boolean): Promise<{ isPremium: boolean }> {
  return fetchApi<{ isPremium: boolean }>(`/admin/users/${userId}/premium`, {
    method: 'PATCH',
    body: JSON.stringify({ isPremium }),
  });
}

export async function deleteUser(userId: string, reason?: string): Promise<{ status: string }> {
  return fetchApi<{ status: string }>(`/admin/users/${userId}`, {
    method: 'DELETE',
    body: JSON.stringify({ reason }),
  });
}

export async function updateUserNickname(userId: string, nickname: string | null): Promise<{ nickname: string | null }> {
  return fetchApi<{ nickname: string | null }>(`/admin/users/${userId}/nickname`, {
    method: 'PATCH',
    body: JSON.stringify({ nickname }),
  });
}

import type {
  PowerbankDto,
  PowerbankListResponse,
  CreatePowerbankDto,
  PresignAvatarDto,
  PresignAvatarResponse,
  ConfirmAvatarDto,
  ProfileResponse,
} from '@mezzo/shared-types';

export type { PowerbankDto, PowerbankListResponse, CreatePowerbankDto };

export async function presignProfilePhoto(data: PresignAvatarDto): Promise<PresignAvatarResponse> {
  return fetchApi<PresignAvatarResponse>('/profiles/me/avatar/presign', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function confirmProfilePhoto(data: ConfirmAvatarDto): Promise<ProfileResponse> {
  return fetchApi<ProfileResponse>('/profiles/me/avatar', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function getProfile(): Promise<ProfileResponse> {
  return fetchApi<ProfileResponse>('/profiles/me');
}

export async function getAvailablePowerbanks(): Promise<PowerbankListResponse> {
  return fetchApi<PowerbankListResponse>('/powerbanks/available');
}

export async function getPowerbanks(shopId?: string): Promise<PowerbankListResponse> {
  const query = shopId ? `?shopId=${shopId}` : '';
  return fetchApi<PowerbankListResponse>(`/powerbanks${query}`);
}

export async function createPowerbank(data: CreatePowerbankDto): Promise<PowerbankDto> {
  return fetchApi<PowerbankDto>('/powerbanks', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function markPowerbankAvailable(id: string): Promise<PowerbankDto> {
  return fetchApi<PowerbankDto>(`/powerbanks/${id}/mark-available`, {
    method: 'PATCH',
  });
}

export async function markPowerbankMaintenance(id: string): Promise<PowerbankDto> {
  return fetchApi<PowerbankDto>(`/powerbanks/${id}/mark-maintenance`, {
    method: 'PATCH',
  });
}

export async function getPowerbank(id: string): Promise<PowerbankDto> {
  return fetchApi<PowerbankDto>(`/powerbanks/${id}`);
}

export async function markPowerbankLost(id: string): Promise<PowerbankDto> {
  return fetchApi<PowerbankDto>(`/powerbanks/${id}/mark-lost`, {
    method: 'PATCH',
  });
}

export async function markPowerbankUnreturned(id: string): Promise<PowerbankDto> {
  return fetchApi<PowerbankDto>(`/powerbanks/${id}/mark-unreturned`, {
    method: 'PATCH',
  });
}

export interface UserSearchResult {
  id: string;
  email: string;
  emailVerified: boolean;
}

export async function searchUsers(query: string, role = 'USER'): Promise<UserSearchResult[]> {
  return fetchApi<UserSearchResult[]>(`/users/search?q=${encodeURIComponent(query)}&role=${role}`);
}

// Admin Dashboard
export interface DashboardStatisticsResponse {
  totalRevenueAllTime: number;
  monthlyRevenue: number;
  dailyRevenue: number;
  activeRentalsCount: number;
  totalUsersCount: number;
  totalTransactionsCount: number;
  averageTransactionValue: number;
  totalPowerbanksCount: number;
}

export interface MonthlyRevenueResponse {
  month: string;
  revenueAmount: number;
  revenueCurrency: string;
  transactionCount: number;
}

export interface DailyRevenueResponse {
  date: string;
  revenueAmount: number;
  revenueCurrency: string;
  transactionCount: number;
}

export interface RevenueByTypeResponse {
  type: string;
  amount: number;
  currency: string;
  percentage: number;
}

export interface RecentTransactionResponse {
  id: string;
  userId: string;
  userEmail: string;
  type: string;
  amount: number;
  currency: string;
  createdAt: Date;
  description: string;
}

export async function getDashboardStatistics(): Promise<DashboardStatisticsResponse> {
  return fetchApi<DashboardStatisticsResponse>('/admin/dashboard/statistics');
}

export async function getMonthlyRevenue(months = 12): Promise<MonthlyRevenueResponse[]> {
  return fetchApi<MonthlyRevenueResponse[]>(`/admin/dashboard/revenue/monthly?months=${months}`);
}

export async function getDailyRevenue(): Promise<DailyRevenueResponse[]> {
  return fetchApi<DailyRevenueResponse[]>('/admin/dashboard/revenue/daily');
}

export async function getRecentTransactions(limit = 50): Promise<RecentTransactionResponse[]> {
  return fetchApi<RecentTransactionResponse[]>(`/admin/dashboard/transactions/recent?limit=${limit}`);
}

export async function getRevenueByType(): Promise<RevenueByTypeResponse[]> {
  return fetchApi<RevenueByTypeResponse[]>('/admin/dashboard/revenue/by-type');
}

export interface CreditUserRequest {
  amount: number;
  reason: string;
}

export interface CreditUserResponse {
  success: boolean;
  newBalance: {
    amount: number;
    currency: string;
  };
  transactionId: string;
}

export async function creditUserAccount(userId: string, data: CreditUserRequest): Promise<CreditUserResponse> {
  return fetchApi<CreditUserResponse>(`/admin/users/${userId}/credit`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

// Pricing Management
export interface PricingResponse {
  id: string;
  base_rate_amount: number;
  base_rate_currency: string;
  hourly_overage_amount: number;
  max_overage_amount: number;
  rental_duration_ms: number;
  effective_from: string;
  created_by: string;
  created_at: string;
}

export interface UpdatePricingRequest {
  base_rate_amount: number;
  hourly_overage_amount: number;
  max_overage_amount: number;
  rental_duration_ms: number;
  effective_from: string;
  reason: string;
}

export async function getChargePricing(): Promise<PricingResponse> {
  return fetchApi<PricingResponse>('/admin/charge/pricing');
}

export async function updateChargePricing(data: UpdatePricingRequest): Promise<PricingResponse> {
  return fetchApi<PricingResponse>('/admin/charge/pricing', {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function getPublicPricing(): Promise<PricingResponse> {
  return fetchApi<PricingResponse>('/rentals/pricing');
}
