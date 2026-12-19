import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity('phone_verification_waivers')
export class PhoneVerificationWaiver {
  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @Column({ name: 'waived_by_id', type: 'uuid', nullable: true })
  waivedById!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
