import type {
  CashTopupDto,
  CashTopupResponse,
  ChargeableDevice,
  CheckoutDto,
  ConfirmCashHandoverDto,
  ConfirmAvatarDto,
  CreateAccessoryDto,
  CreateShopDto,
  CreatePowerbankDto,
  CustomerIdentity,
  GoogleLoginDto,
  LoginDto,
  DeleteShopDto,
  DeleteShopResponse,
  DeviceChargingPaymentResponse,
  DeviceChargingPriceResponse,
  LoginResponse,
  PayForDeviceChargingDto,
  PowerbankDto,
  PowerbankListResponse,
  PresignAvatarDto,
  PresignAvatarResponse,
  PresignCustomerPhotoDto,
  PresignCustomerPhotoResponse,
  SaveCustomerRecordDto,
  SetPhoneWaiverDto,
  ShopDirectoryEntry,
  StaffCashDetail,
  StaffCashSummary,
  ProfileResponse,
  RecordSaleDto,
  ReferralSummary,
  RentalRequirements,
  RegisterDto,
  RegisterResponse,
  ResendPhoneVerificationDto,
  ResendVerificationDto,
  UnreturnedRental,
  UpdateAccessoryDto,
  UpdateDeviceChargingPriceDto,
  UpdatePricingDto,
  UserResponse,
  VerifyEmailDto,
  VerifyPhoneDto,
} from '@mezzo/shared-types';
import { useAuthStore } from './auth';
import { refreshSession, type SessionStore, type SessionTokens } from './session-refresh';

export type { PowerbankDto };

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface ErrorBody {
  message?: string | string[];
  code?: string;
}

async function readErrorBody(response: Response): Promise<ErrorBody> {
  try {
    return (await response.json()) as ErrorBody;
  } catch {
    return {};
  }
}

let refreshInFlight: Promise<boolean> | null = null;

async function exchangeRefreshToken(refreshToken: string): Promise<SessionTokens | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!response.ok) {
      return null;
    }
    const tokens = (await response.json()) as { accessToken: string; refreshToken: string };
    return { token: tokens.accessToken, refreshToken: tokens.refreshToken };
  } catch {
    return null;
  }
}

const sessionStore: SessionStore = {
  reload: () => Promise.resolve(useAuthStore.persist.rehydrate()),
  current: () => {
    const { token, refreshToken } = useAuthStore.getState();
    return { token, refreshToken };
  },
  save: ({ token, refreshToken }) => useAuthStore.getState().setTokens(token, refreshToken),
};

function refreshOnce(staleToken: string): Promise<boolean> {
  refreshInFlight ??= refreshSession(staleToken, sessionStore, exchangeRefreshToken).finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

async function send(endpoint: string, options: RequestInit, token: string | null): Promise<Response> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  try {
    return await fetch(`${API_BASE_URL}${endpoint}`, { ...options, headers });
  } catch {
    throw new ApiError(0, 'Could not reach the server. Check your connection and try again.');
  }
}

async function fetchApi<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = useAuthStore.getState().token;
  let response = await send(endpoint, options, token);

  if (response.status === 401 && token) {
    if (await refreshOnce(token)) {
      response = await send(endpoint, options, useAuthStore.getState().token);
    }
    if (response.status === 401) {
      useAuthStore.getState().clearAuth();
      throw new ApiError(401, 'Your session has expired. Please log in again.', 'SESSION_EXPIRED');
    }
  }

  if (!response.ok) {
    const body = await readErrorBody(response);
    const message = Array.isArray(body.message) ? body.message.join(', ') : body.message;
    throw new ApiError(response.status, message || `Request failed (${response.status})`, body.code);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

function post<T>(endpoint: string, body?: unknown): Promise<T> {
  return fetchApi<T>(endpoint, {
    method: 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function patch<T>(endpoint: string, body?: unknown): Promise<T> {
  return fetchApi<T>(endpoint, {
    method: 'PATCH',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export function login(data: LoginDto): Promise<LoginResponse> {
  return post('/auth/login', data);
}

export function googleLoginRequest(dto: GoogleLoginDto): Promise<LoginResponse> {
  return post('/auth/google', dto);
}

export function register(data: RegisterDto): Promise<RegisterResponse> {
  return post('/auth/register', data);
}

export function verifyEmail(data: VerifyEmailDto): Promise<void> {
  return post('/auth/verify-email', data);
}

export function resendVerification(data: ResendVerificationDto): Promise<void> {
  return post('/auth/resend-verification', data);
}

export function resendPhoneVerification(data: ResendPhoneVerificationDto): Promise<void> {
  return post('/auth/phone/resend', data);
}

export function verifyPhone(data: VerifyPhoneDto): Promise<void> {
  return post('/auth/phone/verify', data);
}

export interface ShopResponse {
  id: string;
  name: string;
  location: string;
  createdAt: string;
}

export function getShops(): Promise<ShopResponse[]> {
  return fetchApi('/shops');
}

export function createShop(data: CreateShopDto): Promise<ShopResponse> {
  return post('/shops', data);
}

export function deleteShop(shopId: string, data: DeleteShopDto): Promise<DeleteShopResponse> {
  return fetchApi(`/shops/${shopId}`, { method: 'DELETE', body: JSON.stringify(data) });
}

export interface StaffAssignment {
  id: string;
  shopId: string;
  userId: string;
  userEmail: string;
  assignedAt: string;
}

export function getShopStaff(shopId: string): Promise<StaffAssignment[]> {
  return fetchApi(`/shops/${shopId}/staff`);
}

export function assignStaffToShop(shopId: string, userId: string): Promise<StaffAssignment> {
  return post(`/shops/${shopId}/staff`, { userId });
}

export function removeStaffFromShop(shopId: string, userId: string): Promise<void> {
  return fetchApi(`/shops/${shopId}/staff/${userId}`, { method: 'DELETE' });
}

export type RentalStatus = 'ACTIVE' | 'RETURNED' | 'OVERDUE' | 'UNRETURNED';

export interface RentalResponse {
  id: string;
  powerbankId: string;
  userId: string;
  shopId: string;
  startedAt: string;
  dueAt: string;
  returnedAt: string | null;
  status: RentalStatus;
  baseChargeAmount: string;
  baseChargeCurrency: string;
  hourlyOverageAmount: string;
  maxOverageAmount: string;
  totalChargedAmount: string;
  totalChargedCurrency: string;
}

export function getRentals(): Promise<{ rentals: RentalResponse[] }> {
  return fetchApi('/rentals');
}

export function getRental(id: string): Promise<RentalResponse> {
  return fetchApi(`/rentals/${id}`);
}

export function checkout(data: CheckoutDto): Promise<{ rental: RentalResponse }> {
  return post('/rentals/checkout', data);
}

export function checkin(rentalId: string): Promise<RentalResponse> {
  return post(`/rentals/${rentalId}/checkin`);
}

export function getUnreturnedRentals(): Promise<UnreturnedRental[]> {
  return fetchApi('/rentals/unreturned');
}

export function markRentalUnreturned(rentalId: string, reason?: string): Promise<RentalResponse> {
  return post(`/rentals/${rentalId}/mark-unreturned`, { rentalId, reason });
}

export function chargeReplacement(rentalId: string, reason?: string): Promise<void> {
  return post(`/rentals/${rentalId}/charge-replacement`, { rentalId, reason });
}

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

export function getPublicPricing(): Promise<PricingResponse> {
  return fetchApi('/rentals/pricing');
}

export function getChargePricing(): Promise<PricingResponse> {
  return fetchApi('/admin/charge/pricing');
}

export function updateChargePricing(data: UpdatePricingDto): Promise<PricingResponse> {
  return fetchApi('/admin/charge/pricing', { method: 'PUT', body: JSON.stringify(data) });
}

export function getDeviceChargingPrices(): Promise<DeviceChargingPriceResponse[]> {
  return fetchApi('/device-charging/prices');
}

export function updateDeviceChargingPrice({
  device,
  price,
}: UpdateDeviceChargingPriceDto & { device: ChargeableDevice }): Promise<DeviceChargingPriceResponse> {
  return fetchApi(`/device-charging/prices/${device}`, { method: 'PUT', body: JSON.stringify({ price }) });
}

export function payForDeviceCharging(data: PayForDeviceChargingDto): Promise<DeviceChargingPaymentResponse> {
  return post('/device-charging/payments', data);
}

export function getOwnDeviceChargingPayments(): Promise<DeviceChargingPaymentResponse[]> {
  return fetchApi('/device-charging/payments/me');
}

export function getShopDeviceChargingPayments(): Promise<DeviceChargingPaymentResponse[]> {
  return fetchApi('/device-charging/payments');
}

export type VerificationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface VerificationResponse {
  id: string;
  userId: string;
  fullName: string;
  phoneNumber: string;
  photoStorageKey: string;
  status: VerificationStatus;
  submittedAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
  reviewNotes: string | null;
}

export function getVerifications(status?: VerificationStatus): Promise<VerificationResponse[]> {
  return fetchApi(`/shops/verifications${status ? `?status=${status}` : ''}`);
}

export function approveVerification(id: string, notes?: string): Promise<VerificationResponse> {
  return post(`/shops/verifications/${id}/approve`, { notes });
}

export function rejectVerification(id: string, notes?: string): Promise<VerificationResponse> {
  return post(`/shops/verifications/${id}/reject`, { notes });
}

export async function getVerificationPhotoUrl(id: string): Promise<string> {
  const { url } = await fetchApi<{ url: string }>(`/shops/verifications/${id}/photo`);
  return url;
}

async function putToStorage(uploadUrl: string, file: File): Promise<void> {
  let response: Response;
  try {
    response = await fetch(uploadUrl, {
      method: 'PUT',
      body: file,
      headers: { 'Content-Type': file.type },
    });
  } catch {
    throw new ApiError(0, 'Upload failed: the storage server could not be reached.');
  }
  if (!response.ok) {
    throw new ApiError(response.status, `Upload failed (${response.status})`);
  }
}

export function getShopDirectory(): Promise<ShopDirectoryEntry[]> {
  return fetchApi('/shops/directory');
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

export function getAccessories(): Promise<{ items: AccessoryResponse[] }> {
  return fetchApi('/accessories');
}

export function createAccessory(data: CreateAccessoryDto): Promise<AccessoryResponse> {
  return post('/accessories', data);
}

export function updateAccessory(id: string, data: UpdateAccessoryDto): Promise<AccessoryResponse> {
  return patch(`/accessories/${id}`, data);
}

interface SaleResponse {
  id: string;
  accessoryId: string;
  soldBy: string;
  quantity: number;
  totalAmount: string;
  totalCurrency: string;
  soldAt: string;
}

export function recordSale(data: RecordSaleDto): Promise<SaleResponse> {
  return post('/accessories/sales', data);
}

interface MoneyAmount {
  amount: number;
  currency: string;
}

interface WalletBalanceResponse {
  available: MoneyAmount;
  pending: MoneyAmount;
  heldInEscrow: MoneyAmount;
}

export function getWalletBalance(): Promise<WalletBalanceResponse> {
  return fetchApi('/wallet');
}

export type WalletActivityKind =
  | 'WALLET_TOPUP'
  | 'ESCROW_FUNDING'
  | 'ESCROW_RELEASE'
  | 'ESCROW_REFUND'
  | 'DISPUTE_RESOLUTION'
  | 'PAYOUT'
  | 'PAYOUT_REVERSAL'
  | 'ADMIN_CREDIT'
  | 'DEVICE_CHARGING'
  | 'OTHER';

interface WalletActivityResponse {
  id: string;
  kind: WalletActivityKind;
  direction: 'IN' | 'OUT';
  amount: MoneyAmount;
  escrowId: string | null;
  occurredAt: string;
}

export function getWalletActivity(): Promise<WalletActivityResponse[]> {
  return fetchApi('/wallet/activity');
}

export function fundWallet(data: {
  amountKobo: number;
}): Promise<{ authorizationUrl: string; reference: string }> {
  return post('/wallet/fund', data);
}

export type UserRole = 'USER' | 'ADMIN' | 'STAFF' | 'ARBITER';

export type UserStatus = 'ACTIVE' | 'SUSPENDED';

export interface UserListResponse {
  id: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
  isPremium: boolean;
  createdAt: string;
  nickname?: string | null;
}

interface AdminUserPage {
  items: UserListResponse[];
  total: number;
  page: number;
  pageSize: number;
}

export async function getUsers(role?: UserRole): Promise<UserListResponse[]> {
  const users: UserListResponse[] = [];
  for (let page = 1; ; page += 1) {
    const result = await fetchApi<AdminUserPage>(
      `/admin/users?page=${page}&pageSize=100${role ? `&role=${role}` : ''}`,
    );
    users.push(...result.items);
    if (users.length >= result.total || result.items.length === 0) {
      return users;
    }
  }
}

export function setUserStatus(
  userId: string,
  data: { status: UserStatus; reason: string },
): Promise<unknown> {
  return patch(`/admin/users/${userId}/status`, data);
}

export interface UserSearchResult {
  id: string;
  email: string;
  emailVerified: boolean;
}

export function searchUsers(query: string, role: UserRole = 'USER'): Promise<UserSearchResult[]> {
  return fetchApi(`/users/search?q=${encodeURIComponent(query)}&role=${role}`);
}

export function updateUserRole(
  userId: string,
  data: { role: UserRole; reason: string },
): Promise<{ before: UserRole; after: UserRole }> {
  return patch(`/admin/users/${userId}/role`, data);
}

export function getCustomer(userId: string): Promise<CustomerIdentity> {
  return fetchApi(`/customers/${userId}`);
}

export function saveCustomerRecord(userId: string, data: SaveCustomerRecordDto): Promise<CustomerIdentity> {
  return fetchApi(`/customers/${userId}/record`, { method: 'PUT', body: JSON.stringify(data) });
}

export async function uploadCustomerPhoto(
  userId: string,
  file: File,
  mimeType: PresignCustomerPhotoDto['mimeType'],
): Promise<NonNullable<SaveCustomerRecordDto['photo']>> {
  const { uploadUrl, key } = await post<PresignCustomerPhotoResponse>(`/customers/${userId}/photo/presign`, {
    mimeType,
  });
  await putToStorage(uploadUrl, file);
  return { key, declaredMime: mimeType };
}

export function setPhoneWaiver(userId: string, data: SetPhoneWaiverDto): Promise<CustomerIdentity> {
  return fetchApi(`/customers/${userId}/phone-waiver`, { method: 'PUT', body: JSON.stringify(data) });
}

export function getRentalRequirements(): Promise<RentalRequirements> {
  return fetchApi('/rentals/requirements');
}

export function verifyUserEmail(userId: string): Promise<{ emailVerifiedAt: string }> {
  return patch(`/admin/users/${userId}/verify-email`);
}

export function toggleUserPremium(userId: string, isPremium: boolean): Promise<{ isPremium: boolean }> {
  return patch(`/admin/users/${userId}/premium`, { isPremium });
}

export function updateUserNickname(
  userId: string,
  nickname: string | null,
): Promise<{ nickname: string | null }> {
  return patch(`/admin/users/${userId}/nickname`, { nickname });
}

export function creditUserAccount(
  userId: string,
  data: { amount: number; reason: string; idempotencyKey: string },
): Promise<{ success: boolean; transactionId: string }> {
  return post(`/admin/users/${userId}/credit`, data);
}

export function recordCashTopup(data: CashTopupDto): Promise<CashTopupResponse> {
  return post('/staff-cash/topups', data);
}

export function getOwnStaffCash(): Promise<StaffCashDetail> {
  return fetchApi('/staff-cash/me');
}

export function getStaffCashList(): Promise<StaffCashSummary[]> {
  return fetchApi('/staff-cash');
}

export function getStaffCash(staffId: string): Promise<StaffCashDetail> {
  return fetchApi(`/staff-cash/${staffId}`);
}

export function confirmCashHandover(staffId: string, data: ConfirmCashHandoverDto): Promise<StaffCashDetail> {
  return post(`/staff-cash/${staffId}/handovers`, data);
}

function presignProfilePhoto(data: PresignAvatarDto): Promise<PresignAvatarResponse> {
  return post('/profiles/me/avatar/presign', data);
}

function confirmProfilePhoto(data: ConfirmAvatarDto): Promise<ProfileResponse> {
  return post('/profiles/me/avatar', data);
}

export async function uploadProfilePhoto(file: File, mimeType: PresignAvatarDto['mimeType']) {
  const { uploadUrl, key } = await presignProfilePhoto({ mimeType });
  await putToStorage(uploadUrl, file);
  return confirmProfilePhoto({ key, declaredMime: mimeType });
}

export function getMe(): Promise<UserResponse> {
  return fetchApi('/users/me');
}

export function getReferralSummary(): Promise<ReferralSummary> {
  return fetchApi('/users/me/referral');
}

export function getProfile(): Promise<ProfileResponse> {
  return fetchApi('/profiles/me');
}

export function getAvailablePowerbanks(shopId?: string): Promise<PowerbankListResponse> {
  return fetchApi(`/powerbanks/available${shopId ? `?shopId=${shopId}` : ''}`);
}

export function getPowerbanks(): Promise<PowerbankListResponse> {
  return fetchApi('/powerbanks');
}

export function getPowerbank(id: string): Promise<PowerbankDto> {
  return fetchApi(`/powerbanks/${id}`);
}

export function createPowerbank(data: CreatePowerbankDto): Promise<PowerbankDto> {
  return post('/powerbanks', data);
}

export type PowerbankAction = 'available' | 'maintenance' | 'lost' | 'unreturned';

export function setPowerbankStatus(id: string, action: PowerbankAction): Promise<PowerbankDto> {
  return patch(`/powerbanks/${id}/mark-${action}`);
}

interface DashboardStatisticsResponse {
  totalRevenueAllTime: number;
  monthlyRevenue: number;
  dailyRevenue: number;
  activeRentalsCount: number;
  totalUsersCount: number;
  totalTransactionsCount: number;
  averageTransactionValue: number;
  totalPowerbanksCount: number;
}

interface RevenuePoint {
  revenueAmount: number;
  revenueCurrency: string;
  transactionCount: number;
}

interface RecentTransactionResponse {
  id: string;
  userId: string;
  userEmail: string;
  type: string;
  amount: number;
  currency: string;
  createdAt: string;
  description: string;
}

export function getDashboardStatistics(): Promise<DashboardStatisticsResponse> {
  return fetchApi('/admin/dashboard/statistics');
}

export function getMonthlyRevenue(months = 12): Promise<Array<RevenuePoint & { month: string }>> {
  return fetchApi(`/admin/dashboard/revenue/monthly?months=${months}`);
}

export function getDailyRevenue(): Promise<Array<RevenuePoint & { date: string }>> {
  return fetchApi('/admin/dashboard/revenue/daily');
}

export function getRecentTransactions(limit = 50): Promise<RecentTransactionResponse[]> {
  return fetchApi(`/admin/dashboard/transactions/recent?limit=${limit}`);
}
