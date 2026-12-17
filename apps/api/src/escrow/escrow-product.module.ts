import { Module } from '@nestjs/common';
import { EscrowModule } from './escrow/escrow.module';
import { EvidenceModule } from './evidence/evidence.module';
import { ChatModule } from './chat/chat.module';
import { DisputeModule } from './disputes/dispute.module';
import { ArbitrationModule } from './arbitration/arbitration.module';
import { ReceiptsModule } from './receipts/receipts.module';
import { WhatsappModule } from './whatsapp/whatsapp.module';
import { WaitlistModule } from './waitlist/waitlist.module';
import { StellarModule } from './stellar/stellar.module';

@Module({
  imports: [
    EscrowModule,
    EvidenceModule,
    ChatModule,
    DisputeModule,
    ArbitrationModule,
    ReceiptsModule,
    WhatsappModule,
    WaitlistModule,
    StellarModule,
  ],
})
export class EscrowProductModule {}
