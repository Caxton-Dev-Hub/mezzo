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
  month: string; // YYYY-MM format
  revenueAmount: number;
  revenueCurrency: string;
  transactionCount: number;
}

export interface DailyRevenueResponse {
  date: string; // YYYY-MM-DD format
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

export interface CreditUserRequest {
  amount: number; // in kobo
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
