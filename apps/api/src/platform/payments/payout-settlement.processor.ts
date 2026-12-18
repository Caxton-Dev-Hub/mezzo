import { Processor, WorkerHost } from '@nestjs/bullmq';
import { PayoutService } from './payout.service';
import { PAYOUT_SETTLEMENT_QUEUE } from './payout-settlement-queue.constants';

@Processor(PAYOUT_SETTLEMENT_QUEUE)
export class PayoutSettlementProcessor extends WorkerHost {
  constructor(private readonly payoutService: PayoutService) {
    super();
  }

  async process(): Promise<void> {
    await this.payoutService.settleStalePendingPayouts();
  }
}
