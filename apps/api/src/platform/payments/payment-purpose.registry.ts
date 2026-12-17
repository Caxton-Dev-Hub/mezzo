import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { PaymentIntent } from '../database/entities/payment-intent.entity';

export type PaymentPurpose = PaymentIntent['fundingType'];

export interface PaymentPurposeHandler {
  readonly purpose: PaymentPurpose;
  onSettled(intent: PaymentIntent, manager: EntityManager): Promise<void>;
}

@Injectable()
export class PaymentPurposeRegistry {
  private readonly handlers: PaymentPurposeHandler[] = [];

  register(handler: PaymentPurposeHandler): void {
    this.handlers.push(handler);
  }

  async settle(intent: PaymentIntent, manager: EntityManager): Promise<void> {
    for (const handler of this.handlers) {
      if (handler.purpose === intent.fundingType) {
        await handler.onSettled(intent, manager);
      }
    }
  }
}
