import { KycTier } from '../../identity/kyc/entities/kyc-tier.enum';
import { UserRole } from '../../identity/users/entities/user-role.enum';
import { UserStatus } from '../../identity/users/entities/user-status.enum';
import { generateReferralCode } from '../../identity/users/referral-code';
import { EmailVerificationCode } from '../entities/email-verification-code.entity';
import { PasswordResetToken } from '../entities/password-reset-token.entity';
import { PhoneVerificationCode } from '../entities/phone-verification-code.entity';
import { RefreshToken } from '../entities/refresh-token.entity';
import { User } from '../entities/user.entity';
import { JsonCollectionSchema } from './json-repository';

export const USERS_COLLECTION: JsonCollectionSchema<User> = {
  table: 'users',
  entity: 'User',
  fields: [
    'id',
    'email',
    'passwordHash',
    'googleSub',
    'phone',
    'role',
    'status',
    'kycTier',
    'businessName',
    'nickname',
    'bio',
    'location',
    'avatarKey',
    'emailVerifiedAt',
    'phoneVerifiedAt',
    'verifiedPhone',
    'isPremium',
    'referralCode',
    'referredById',
    'createdAt',
    'updatedAt',
  ],
  dateFields: ['emailVerifiedAt', 'phoneVerifiedAt', 'createdAt', 'updatedAt'],
  unique: [['email'], ['googleSub'], ['verifiedPhone'], ['referralCode']],
  hasUpdatedAt: true,
  defaults: () => ({
    passwordHash: null,
    googleSub: null,
    phone: null,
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
    referralCode: generateReferralCode(),
    referredById: null,
  }),
};

export const REFRESH_TOKENS_COLLECTION: JsonCollectionSchema<RefreshToken> = {
  table: 'refresh_tokens',
  entity: 'RefreshToken',
  fields: ['id', 'userId', 'familyId', 'tokenHash', 'expiresAt', 'revokedAt', 'createdAt'],
  dateFields: ['expiresAt', 'revokedAt', 'createdAt'],
  unique: [],
  hasUpdatedAt: false,
  defaults: () => ({ revokedAt: null }),
};

export const PASSWORD_RESET_TOKENS_COLLECTION: JsonCollectionSchema<PasswordResetToken> = {
  table: 'password_reset_tokens',
  entity: 'PasswordResetToken',
  fields: ['id', 'userId', 'tokenHash', 'expiresAt', 'usedAt', 'createdAt'],
  dateFields: ['expiresAt', 'usedAt', 'createdAt'],
  unique: [['tokenHash']],
  hasUpdatedAt: false,
  defaults: () => ({ usedAt: null }),
};

export const EMAIL_VERIFICATION_CODES_COLLECTION: JsonCollectionSchema<EmailVerificationCode> = {
  table: 'email_verification_codes',
  entity: 'EmailVerificationCode',
  fields: ['id', 'userId', 'codeHash', 'attempts', 'expiresAt', 'usedAt', 'createdAt'],
  dateFields: ['expiresAt', 'usedAt', 'createdAt'],
  unique: [['userId']],
  hasUpdatedAt: false,
  defaults: () => ({ attempts: 0, usedAt: null }),
};

export const PHONE_VERIFICATION_CODES_COLLECTION: JsonCollectionSchema<PhoneVerificationCode> = {
  table: 'phone_verification_codes',
  entity: 'PhoneVerificationCode',
  fields: ['id', 'userId', 'codeHash', 'attempts', 'expiresAt', 'usedAt', 'createdAt'],
  dateFields: ['expiresAt', 'usedAt', 'createdAt'],
  unique: [['userId']],
  hasUpdatedAt: false,
  defaults: () => ({ attempts: 0, usedAt: null }),
};
