import { createHash, randomInt } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PhoneVerificationCode } from '../../database/entities/phone-verification-code.entity';
import { User } from '../../database/entities/user.entity';
import { toTermiiPhoneNumber } from '../../common/termii-phone-number';
import { isUniqueViolation } from '../../ledger/is-unique-violation';
import { InvalidVerificationCodeError } from './errors/invalid-verification-code.error';
import { PhoneAlreadyInUseError } from './errors/phone-already-in-use.error';
import {
  PHONE_VERIFICATION_MAILER,
  PhoneVerificationMailer,
} from './mailers/phone-verification-mailer.interface';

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
    if (!user.phone) {
      this.logger.warn(`User ${user.id} has no phone number, cannot send verification code`);
      return;
    }

    const existing = await this.codes.findOne({ where: { userId: user.id } });
    const code = this.generateCode();
    const ttlMinutes = this.configService.getOrThrow<number>('PHONE_VERIFICATION_CODE_TTL_MINUTES');

    await this.codes.save({
      ...(existing ?? this.codes.create({ userId: user.id })),
      codeHash: this.hashCode(code, user.phone),
      attempts: 0,
      expiresAt: new Date(Date.now() + ttlMinutes * 60 * 1000),
      usedAt: null,
    });

    try {
      await this.mailer.send({ recipientPhone: user.phone, code });
    } catch (error) {
      this.logger.error(
        `Verification SMS for user ${user.id} could not be delivered via ${this.mailer.name}: ` +
          `${String(error)}. The code is stored, so the account can still be verified once ` +
          'delivery is working or the code is resent.',
      );
    }
  }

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
    if (user.phone !== phone) {
      this.logger.log(`Updating phone number for user ${userId}`);
      user.phone = phone;
      user.phoneVerifiedAt = null;
      await this.users.save(user);
    }

    await this.sendCode(user);
  }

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

    if (!user.phone || !record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
      throw new InvalidVerificationCodeError();
    }

    if (record.codeHash !== this.hashCode(code, user.phone)) {
      record.attempts += 1;
      if (record.attempts >= maxAttempts) {
        record.usedAt = new Date();
      }
      await this.codes.save(record);
      throw new InvalidVerificationCodeError();
    }

    record.usedAt = new Date();
    await this.codes.save(record);

    await this.claimPhone(user, toTermiiPhoneNumber(user.phone));
  }

  private async claimPhone(user: User, verifiedPhone: string): Promise<void> {
    if (await this.users.findOne({ where: { verifiedPhone } })) {
      throw new PhoneAlreadyInUseError();
    }

    user.phoneVerifiedAt = new Date();
    user.verifiedPhone = verifiedPhone;
    try {
      await this.users.save(user);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new PhoneAlreadyInUseError();
      }
      throw error;
    }
  }

  private generateCode(): string {
    return randomInt(0, 1_000_000).toString().padStart(6, '0');
  }

  private hashCode(code: string, phone: string): string {
    return createHash('sha256').update(`${toTermiiPhoneNumber(phone)}:${code}`).digest('hex');
  }
}
