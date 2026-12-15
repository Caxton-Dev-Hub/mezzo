import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RentalPricing } from '../database/entities/rental-pricing.entity';
import {
  BASE_RATE_KOBO,
  HOURLY_OVERAGE_KOBO,
  MAX_OVERAGE_KOBO,
  RENTAL_DURATION_MS,
} from './entities/pricing.constants';

interface CachedPricing {
  value: RentalPricing;
  expiresAt: number;
}

@Injectable()
export class PricingService {
  private readonly logger = new Logger(PricingService.name);
  private cache: CachedPricing | null = null;
  private readonly CACHE_TTL_MS = 60_000; // 60 seconds

  constructor(
    @InjectRepository(RentalPricing)
    private readonly pricingRepository: Repository<RentalPricing>,
  ) {}

  async getActivePricing(): Promise<RentalPricing> {
    const now = Date.now();

    // Return cached value if still valid
    if (this.cache && this.cache.expiresAt > now) {
      return this.cache.value;
    }

    try {
      const pricing = await this.pricingRepository
        .createQueryBuilder('pricing')
        .where('pricing.effective_from <= :now', { now: new Date() })
        .orderBy('pricing.effective_from', 'DESC')
        .limit(1)
        .getOne();

      if (pricing) {
        this.cache = {
          value: pricing,
          expiresAt: now + this.CACHE_TTL_MS,
        };
        return pricing;
      }

      this.logger.warn('No active pricing found in database, falling back to hardcoded constants');
      return this.getFallbackPricing();
    } catch (error) {
      this.logger.error('Failed to fetch active pricing from database, using fallback', error);
      return this.getFallbackPricing();
    }
  }

  private getFallbackPricing(): RentalPricing {
    const pricing = new RentalPricing();
    pricing.id = '00000000-0000-0000-0000-000000000000';
    pricing.baseRateAmount = BASE_RATE_KOBO.toString();
    pricing.baseRateCurrency = 'NGN';
    pricing.hourlyOverageAmount = HOURLY_OVERAGE_KOBO.toString();
    pricing.maxOverageAmount = MAX_OVERAGE_KOBO.toString();
    pricing.rentalDurationMs = RENTAL_DURATION_MS.toString();
    pricing.effectiveFrom = new Date('2024-01-01T00:00:00Z');
    pricing.createdBy = '00000000-0000-0000-0000-000000000000';
    pricing.createdAt = new Date('2024-01-01T00:00:00Z');
    return pricing;
  }

  async calculateBaseCharge(): Promise<number> {
    const pricing = await this.getActivePricing();
    return Number(pricing.baseRateAmount);
  }

  async calculateOverageCharge(hoursOverdue: number): Promise<number> {
    const pricing = await this.getActivePricing();
    const hourlyRate = Number(pricing.hourlyOverageAmount);
    const maxOverage = Number(pricing.maxOverageAmount);
    return Math.min(hoursOverdue * hourlyRate, maxOverage);
  }

  clearCache(): void {
    this.cache = null;
  }
}
