import { createHash } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueryFailedError, Repository } from 'typeorm';
import { PhoneVerificationService } from './phone-verification.service';
import { FakeSmsMailer } from './mailers/fake-sms-verification.mailer';
import { InvalidVerificationCodeError } from './errors/invalid-verification-code.error';
import { PhoneAlreadyInUseError } from './errors/phone-already-in-use.error';
import { PhoneVerificationCode } from '../../database/entities/phone-verification-code.entity';
import { User } from '../../database/entities/user.entity';
import { UserRole } from '../users/entities/user-role.enum';
import { UserStatus } from '../users/entities/user-status.enum';
import { KycTier } from '../kyc/entities/kyc-tier.enum';

function buildUser(overrides: Partial<User> = {}): User {
  return {
    id: 'user-1',
    email: 'buyer@example.com',
    passwordHash: 'argon2-hash',
    googleSub: null,
    phone: '+2348012345678',
    role: UserRole.USER,
    status: UserStatus.ACTIVE,
    kycTier: KycTier.TIER_0,
    businessName: null,
    nickname: null,
    bio: null,
    location: null,
    avatarKey: null,
    emailVerifiedAt: null,
    phoneVerifiedAt: null,
    verifiedPhone: null,
    isPremium: false,
    referralCode: 'ABCD2345',
    referredById: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function buildCode(overrides: Partial<PhoneVerificationCode> = {}): PhoneVerificationCode {
  return {
    id: 'code-1',
    userId: 'user-1',
    codeHash: 'hash',
    attempts: 0,
    expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    usedAt: null,
    createdAt: new Date(),
    ...overrides,
  } as PhoneVerificationCode;
}

const CONFIG: Record<string, unknown> = {
  PHONE_VERIFICATION_CODE_TTL_MINUTES: 15,
  PHONE_VERIFICATION_MAX_ATTEMPTS: 5,
};

type SaveCodeMock = jest.Mock<Promise<PhoneVerificationCode>, [PhoneVerificationCode]>;

interface Harness {
  service: PhoneVerificationService;
  codes: { findOne: jest.Mock; create: jest.Mock; save: SaveCodeMock; update: jest.Mock };
  users: { findOne: jest.Mock; save: jest.Mock };
  mailer: FakeSmsMailer;
}

function buildHarness(): Harness {
  const codes = {
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((partial: Partial<PhoneVerificationCode>) => partial),
    save: jest.fn((entity: PhoneVerificationCode) => Promise.resolve(entity)) as SaveCodeMock,
    update: jest.fn().mockResolvedValue(undefined),
  };
  const users = {
    findOne: jest.fn().mockResolvedValue(null),
    save: jest.fn((entity: User) => Promise.resolve(entity)),
  };
  const configService = { getOrThrow: jest.fn((key: string) => CONFIG[key]) };
  const mailer = new FakeSmsMailer();

  const service = new PhoneVerificationService(
    codes as unknown as Repository<PhoneVerificationCode>,
    users as unknown as Repository<User>,
    configService as unknown as ConfigService,
    mailer,
  );

  return { service, codes, users, mailer };
}

function hashOf(code: string, phone = '2348012345678'): string {
  return createHash('sha256').update(`${phone}:${code}`).digest('hex');
}

describe('PhoneVerificationService', () => {
  describe('sendCode', () => {
    it('stores only a hash of the sent code', async () => {
      const { service, codes, mailer } = buildHarness();
      const user = buildUser();

      await service.sendCode(user);

      expect(mailer.sent).toHaveLength(1);
      const sentCode = mailer.sent[0].code;
      expect(sentCode).toMatch(/^\d{6}$/);

      const saved = codes.save.mock.calls[0][0];
      expect(saved.codeHash).toBe(hashOf(sentCode));
      expect(saved.codeHash).not.toBe(sentCode);
      expect(mailer.sent[0].recipientPhone).toBe(user.phone);
    });

    it('keeps the stored code when the mailer cannot deliver it', async () => {
      const { service, codes, mailer } = buildHarness();
      jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      jest.spyOn(mailer, 'send').mockRejectedValue(new Error('SMS delivery failed'));

      await expect(service.sendCode(buildUser())).resolves.toBeUndefined();

      const saved = codes.save.mock.calls[0][0] as { codeHash: string };
      expect(saved.codeHash).toMatch(/^[0-9a-f]{64}$/);
    });

    it('replaces any outstanding code for the user in place, resetting attempts', async () => {
      const { service, codes } = buildHarness();
      codes.findOne.mockResolvedValue(buildCode({ attempts: 3, usedAt: new Date() }));

      await service.sendCode(buildUser());

      const saved = codes.save.mock.calls[0][0];
      expect(saved.id).toBe('code-1');
      expect(saved.attempts).toBe(0);
      expect(saved.usedAt).toBeNull();
    });
  });

  describe('resendForUser', () => {
    it('sends a fresh code for a known, unverified phone', async () => {
      const { service, users, mailer } = buildHarness();
      users.findOne.mockResolvedValue(buildUser());

      await service.resendForUser('user-1', '+2348012345678');

      expect(mailer.sent).toHaveLength(1);
    });

    it('stores a changed number without writing either number to the logs', async () => {
      const { service, users, mailer } = buildHarness();
      const log = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
      users.findOne.mockResolvedValue(buildUser());

      await service.resendForUser('user-1', '+2348055555555');

      expect(users.save).toHaveBeenCalledWith(
        expect.objectContaining({ phone: '+2348055555555', phoneVerifiedAt: null }),
      );
      expect(mailer.sent[0].recipientPhone).toBe('+2348055555555');
      expect(JSON.stringify(log.mock.calls)).not.toMatch(/\+234/);
    });

    it('sends nothing when the account no longer exists', async () => {
      const { service, users, mailer } = buildHarness();
      users.findOne.mockResolvedValue(null);

      await expect(service.resendForUser('missing', '+2348099999999')).resolves.toBeUndefined();
      expect(mailer.sent).toHaveLength(0);
    });

    it('stays silent for an already-verified phone', async () => {
      const { service, users, mailer } = buildHarness();
      users.findOne.mockResolvedValue(buildUser({ phoneVerifiedAt: new Date() }));

      await service.resendForUser('user-1', '+2348012345678');

      expect(mailer.sent).toHaveLength(0);
    });
  });

  describe('verifyForUser', () => {
    it('marks the user verified on a matching code', async () => {
      const { service, users, codes } = buildHarness();
      users.findOne.mockResolvedValueOnce(buildUser({ phone: '0801 234 5678' }));
      codes.findOne.mockResolvedValue(buildCode({ codeHash: hashOf('123456') }));

      await service.verifyForUser('user-1', '123456');

      expect(users.save).toHaveBeenCalledWith(
        expect.objectContaining({
          phoneVerifiedAt: expect.any(Date) as Date,
          verifiedPhone: '2348012345678',
        }),
      );
      const savedCode = codes.save.mock.calls[0][0];
      expect(savedCode.usedAt).toBeInstanceOf(Date);
    });

    it('refuses a number that another account has verified, however it was typed', async () => {
      const { service, users, codes } = buildHarness();
      users.findOne
        .mockResolvedValueOnce(buildUser({ phone: '08012345678' }))
        .mockResolvedValueOnce(buildUser({ id: 'user-2', verifiedPhone: '2348012345678' }));
      codes.findOne.mockResolvedValue(buildCode({ codeHash: hashOf('123456') }));

      await expect(service.verifyForUser('user-1', '123456')).rejects.toBeInstanceOf(
        PhoneAlreadyInUseError,
      );

      expect(users.findOne).toHaveBeenLastCalledWith({ where: { verifiedPhone: '2348012345678' } });
      expect(users.save).not.toHaveBeenCalled();
    });

    it('refuses the slower of two accounts verifying one number at the same time', async () => {
      const { service, users, codes } = buildHarness();
      users.findOne.mockResolvedValueOnce(buildUser());
      codes.findOne.mockResolvedValue(buildCode({ codeHash: hashOf('123456') }));
      users.save.mockRejectedValue(
        new QueryFailedError('UPDATE', [], Object.assign(new Error('duplicate'), { code: '23505' })),
      );

      await expect(service.verifyForUser('user-1', '123456')).rejects.toBeInstanceOf(
        PhoneAlreadyInUseError,
      );
    });

    it('rejects a code that was texted to a different number', async () => {
      const { service, users, codes } = buildHarness();
      users.findOne.mockResolvedValueOnce(buildUser());
      codes.findOne.mockResolvedValue(
        buildCode({ codeHash: hashOf('123456', '2348055555555') }),
      );

      await expect(service.verifyForUser('user-1', '123456')).rejects.toBeInstanceOf(
        InvalidVerificationCodeError,
      );
      expect(users.save).not.toHaveBeenCalled();
    });

    it('rejects a wrong code and records the attempt', async () => {
      const { service, users, codes } = buildHarness();
      users.findOne.mockResolvedValue(buildUser());
      codes.findOne.mockResolvedValue(buildCode({ codeHash: hashOf('123456'), attempts: 0 }));

      await expect(
        service.verifyForUser('user-1', '000000'),
      ).rejects.toBeInstanceOf(InvalidVerificationCodeError);

      const savedCode = codes.save.mock.calls[0][0];
      expect(savedCode.attempts).toBe(1);
      expect(savedCode.usedAt).toBeNull();
      expect(users.save).not.toHaveBeenCalled();
    });

    it('invalidates the code once the max attempt count is reached', async () => {
      const { service, users, codes } = buildHarness();
      users.findOne.mockResolvedValue(buildUser());
      codes.findOne.mockResolvedValue(buildCode({ codeHash: hashOf('123456'), attempts: 4 }));

      await expect(
        service.verifyForUser('user-1', '000000'),
      ).rejects.toBeInstanceOf(InvalidVerificationCodeError);

      const savedCode = codes.save.mock.calls[0][0];
      expect(savedCode.attempts).toBe(5);
      expect(savedCode.usedAt).toBeInstanceOf(Date);
    });

    it('rejects an expired code', async () => {
      const { service, users, codes } = buildHarness();
      users.findOne.mockResolvedValue(buildUser());
      codes.findOne.mockResolvedValue(
        buildCode({ codeHash: hashOf('123456'), expiresAt: new Date(Date.now() - 1000) }),
      );

      await expect(
        service.verifyForUser('user-1', '123456'),
      ).rejects.toBeInstanceOf(InvalidVerificationCodeError);
      expect(users.save).not.toHaveBeenCalled();
    });

    it('rejects when there is no outstanding code', async () => {
      const { service, users, codes } = buildHarness();
      users.findOne.mockResolvedValue(buildUser());
      codes.findOne.mockResolvedValue(null);

      await expect(
        service.verifyForUser('user-1', '123456'),
      ).rejects.toBeInstanceOf(InvalidVerificationCodeError);
    });

    it('rejects verification when the account no longer exists', async () => {
      const { service, users } = buildHarness();
      users.findOne.mockResolvedValue(null);

      await expect(
        service.verifyForUser('user-1', '123456'),
      ).rejects.toBeInstanceOf(InvalidVerificationCodeError);
    });

    it('leaves an already-verified phone untouched', async () => {
      const { service, users, codes } = buildHarness();
      users.findOne.mockResolvedValue(buildUser({ phoneVerifiedAt: new Date() }));

      await service.verifyForUser('user-1', '123456');

      expect(codes.findOne).not.toHaveBeenCalled();
      expect(users.save).not.toHaveBeenCalled();
    });
  });
});
