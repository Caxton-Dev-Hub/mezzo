export enum PowerbankStatus {
  AVAILABLE = 'AVAILABLE',
  RENTED = 'RENTED',
  OVERDUE = 'OVERDUE',
  UNRETURNED = 'UNRETURNED',
  LOST = 'LOST',
  MAINTENANCE = 'MAINTENANCE',
  CHARGING = 'CHARGING',
}

export interface PowerbankDto {
  id: string;
  shopId: string;
  number: string;
  status: PowerbankStatus;
  replacementPriceAmount: string;
  replacementPriceCurrency: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PowerbankListResponse {
  items: PowerbankDto[];
}
