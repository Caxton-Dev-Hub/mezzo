import { createHash, randomInt } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PhoneVerificationCode } from '../../database/entities/phone-verification-code.entity';
import { User } from '../../database/entities/user.entity';
import { InvalidVerificationCodeError } from './errors/invalid-verification-code.error';
import {
  PHONE_VERIFICATION_MAILER,
  PhoneVerificationMailer,
} from './mailers/phone-verification-mailer.interface';

export interface ResendPhoneVerificationDto {
  phone: string;
}

export interface VerifyPhoneDto {
  phone: string;
  code: string;
}

@Injectable()
export class PhoneVerificationService {
  private readonly logger = new Logger(PhoneVerificationService.name);

  constructor(
    @InjectRepository(PhoneVerificationCode)
    private readonly codes: Repository<PhoneVerificationCode>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly configService: ConfigService,
    @Inject(PHONE_VERIFICATION_MAILER)
    private readonly mailer: PhoneVerificationMailer,
  ) {}

  async sendCode(user: User): Promise<void> {
    const existing = await this.codes.findOne({ where: { userId: user.id } });
    const code = this.generateCode();
    const ttlMinutes = this.configService.getOrThrow<number>('PHONE_VERIFICATION_CODE_TTL_MINUTES');

    await this.codes.save({
      ...(existing ?? this.codes.create({ userId: user.id })),
      codeHash: this.hashCode(code),
      attempts: 0,
      expiresAt: new Date(Date.now() + ttlMinutes * 60 * 1000),
      usedAt: null,
    });

    if (!user.phone) {
      this.logger.warn(`User ${user.id} has no phone number, cannot send verification code`);
      return;
    }

    try {
      await this.mailer.send({ recipientPhone: user.phone, code });
    } catch (error) {
      this.logger.error(
        `Verification SMS to ${user.phone} could not be delivered via ${this.mailer.name}: ` +
          `${String(error)}. The code is stored, so the account can still be verified once ` +
          'delivery is working or the code is resent.',
      );
    }
  }

  async resend(dto: ResendPhoneVerificationDto): Promise<void> {
    // Try to find user by phone first
    const user = await this.users.findOne({ where: { phone: dto.phone } });

    // If not found by phone, this might be their first verification attempt
    // The endpoint should be called with authentication, but for now we'll log a warning
    if (!user) {
      this.logger.warn(
        `No user found with phone ${dto.phone}. User must set phone number before verification.`,
      );
      return;
    }

    if (user.phoneVerifiedAt) {
      this.logger.debug(`Phone ${dto.phone} already verified, skipping resend`);
      return;
    }

    await this.sendCode(user);
  }

  /**
   * Resend verification code for authenticated user.
   * Updates user's phone number if changed.
   */
  async resendForUser(userId: string, phone: string): Promise<void> {
    const user = await this.users.findOne({ where: { id: userId } });

    if (!user) {
      this.logger.warn(`User ${userId} not found`);
      return;
    }

    if (user.phoneVerifiedAt) {
      this.logger.debug(`User ${userId} phone already verified, skipping resend`);
      return;
    }

    // Update phone number if different or not set
    if (user.phone !== phone) {
      this.logger.log(`Updating user ${userId} phone from ${user.phone} to ${phone}`);
      user.phone = phone;
      // Reset verification status when phone changes
      user.phoneVerifiedAt = null;
      await this.users.save(user);
    }

    await this.sendCode(user);
  }

  /**
   * Verify phone code for authenticated user.
   */
  async verifyForUser(userId: string, code: string): Promise<void> {
    const user = await this.users.findOne({ where: { id: userId } });

    if (!user) {
      throw new InvalidVerificationCodeError();
    }

    if (user.phoneVerifiedAt) {
      this.logger.debug(`User ${userId} phone already verified`);
      return;
    }

    const record = await this.codes.findOne({ where: { userId: user.id } });
    const maxAttempts = this.configService.getOrThrow<number>('PHONE_VERIFICATION_MAX_ATTEMPTS');

    if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
      throw new InvalidVerificationCodeError();
    }

    if (record.codeHash !== this.hashCode(code)) {
      record.attempts += 1;
      if (record.attempts >= maxAttempts) {
        record.usedAt = new Date();
      }
      await this.codes.save(record);
      throw new InvalidVerificationCodeError();
    }

    record.usedAt = new Date();
    await this.codes.save(record);

    user.phoneVerifiedAt = new Date();
    await this.users.save(user);
  }

  async verify(dto: VerifyPhoneDto): Promise<void> {
    const user = await this.users.findOne({ where: { phone: dto.phone } });

    if (!user || user.phoneVerifiedAt) {
      throw new InvalidVerificationCodeError();
    }

    const record = await this.codes.findOne({ where: { userId: user.id } });
    const maxAttempts = this.configService.getOrThrow<number>('PHONE_VERIFICATION_MAX_ATTEMPTS');

    if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
      throw new InvalidVerificationCodeError();
    }

    if (record.codeHash !== this.hashCode(dto.code)) {
      record.attempts += 1;
      if (record.attempts >= maxAttempts) {
        record.usedAt = new Date();
      }
      await this.codes.save(record);
      throw new InvalidVerificationCodeError();
    }

    record.usedAt = new Date();
    await this.codes.save(record);

    user.phoneVerifiedAt = new Date();
    await this.users.save(user);
  }

  private generateCode(): string {
    return randomInt(0, 1_000_000).toString().padStart(6, '0');
  }

  private hashCode(code: string): string {
    return createHash('sha256').update(code).digest('hex');
  }
}
