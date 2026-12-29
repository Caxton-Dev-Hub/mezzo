import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { UsersService } from './users.service';
import { User } from '../../database/entities/user.entity';
import { UserRole } from './entities/user-role.enum';
import { UserStatus } from './entities/user-status.enum';
import { KycTier } from '../kyc/entities/kyc-tier.enum';
import { StorageProvider } from '../../storage/storage-provider.interface';
import { InvalidReferralCodeError } from './errors/invalid-referral-code.error';

function buildUser(overrides: Partial<User> = {}): User {
  return {
    id: 'user-1',
    email: 'buyer@example.com',
    passwordHash: 'argon2-hash',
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
    referralCode: 'ABCD2345',
    referredById: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

class InMemoryUserRepository {
  readonly rows: User[] = [];

  findOne({ where }: { where: Partial<User> }): Promise<User | null> {
    const match = this.rows.find((row) =>
      Object.entries(where).every(([key, value]) => row[key as keyof User] === value),
    );
    return Promise.resolve(match ?? null);
  }

  count({ where }: { where: Partial<User> }): Promise<number> {
    return Promise.resolve(
      this.rows.filter((row) =>
        Object.entries(where).every(([key, value]) => row[key as keyof User] === value),
      ).length,
    );
  }

  create(entity: Partial<User>): User {
    return buildUser({ ...entity, id: `user-${this.rows.length + 1}` });
  }

  save(entity: User): Promise<User> {
    const index = this.rows.findIndex((row) => row.id === entity.id);
    if (index >= 0) {
      this.rows[index] = entity;
    } else {
      this.rows.push(entity);
    }
    return Promise.resolve(entity);
  }
}

function buildUsersService(bootstrapAdminEmails = ''): {
  usersService: UsersService;
  repository: InMemoryUserRepository;
} {
  const repository = new InMemoryUserRepository();
  const configService = {
    get: () => bootstrapAdminEmails,
  } as unknown as ConfigService;

  const mockStorage = {
    getPresignedDownloadUrl: jest.fn().mockResolvedValue(null),
    getPresignedUploadUrl: jest.fn().mockResolvedValue(''),
  } as unknown as StorageProvider;

  return {
    usersService: new UsersService(
      repository as unknown as Repository<User>,
      configService,
      mockStorage,
    ),
    repository,
  };
}

describe('UsersService.linkOrCreateGoogleUser', () => {
  it('creates a passwordless account for a first-time Google user', async () => {
    const { usersService } = buildUsersService();

    const user = await usersService.linkOrCreateGoogleUser('google-1', 'New.User@Example.com');

    expect(user.email).toBe('new.user@example.com');
    expect(user.googleSub).toBe('google-1');
    expect(user.passwordHash).toBeNull();
    expect(user.role).toBe(UserRole.USER);
  });

  it('links Google to an existing password account with the same email', async () => {
    const { usersService, repository } = buildUsersService();
    repository.rows.push(
      buildUser({ email: 'buyer@example.com', passwordHash: 'argon2-hash', emailVerifiedAt: new Date() }),
    );

    const user = await usersService.linkOrCreateGoogleUser('google-1', 'Buyer@Example.com');

    expect(user.id).toBe('user-1');
    expect(user.googleSub).toBe('google-1');
    expect(user.passwordHash).toBe('argon2-hash');
    expect(repository.rows).toHaveLength(1);
  });

  it('drops the password of an account whose email was never verified', async () => {
    const { usersService, repository } = buildUsersService();
    repository.rows.push(
      buildUser({ email: 'buyer@example.com', passwordHash: 'set-by-a-stranger', emailVerifiedAt: null }),
    );

    const user = await usersService.linkOrCreateGoogleUser('google-1', 'buyer@example.com');

    expect(user.googleSub).toBe('google-1');
    expect(user.passwordHash).toBeNull();
    expect(user.emailVerifiedAt).toBeInstanceOf(Date);
  });

  it('returns the same account on repeat sign-in without duplicating it', async () => {
    const { usersService, repository } = buildUsersService();

    const first = await usersService.linkOrCreateGoogleUser('google-1', 'buyer@example.com');
    const second = await usersService.linkOrCreateGoogleUser('google-1', 'buyer@example.com');

    expect(second.id).toBe(first.id);
    expect(repository.rows).toHaveLength(1);
  });

  it('follows the Google subject when the account email has since changed', async () => {
    const { usersService, repository } = buildUsersService();
    repository.rows.push(buildUser({ email: 'old@example.com', googleSub: 'google-1' }));

    const user = await usersService.linkOrCreateGoogleUser('google-1', 'new@example.com');

    expect(user.id).toBe('user-1');
    expect(user.email).toBe('old@example.com');
    expect(repository.rows).toHaveLength(1);
  });

  it('grants admin to a bootstrap email arriving through Google', async () => {
    const { usersService } = buildUsersService('admin@mezzo.app');

    const user = await usersService.linkOrCreateGoogleUser('google-1', 'Admin@Mezzo.app');

    expect(user.role).toBe(UserRole.ADMIN);
  });
});

describe('UsersService referrals', () => {
  it('gives every new account its own referral code and no referrer', async () => {
    const { usersService } = buildUsersService();

    const first = await usersService.create('one@example.com', 'hash');
    const second = await usersService.linkOrCreateGoogleUser('google-1', 'two@example.com');

    expect(first.referralCode).toMatch(/^[A-Z2-9]{8}$/);
    expect(second.referralCode).toMatch(/^[A-Z2-9]{8}$/);
    expect(first.referredById).toBeNull();
    expect(second.referredById).toBeNull();
  });

  it('records the referrer when signing up with their code, in any case', async () => {
    const { usersService, repository } = buildUsersService();
    repository.rows.push(buildUser({ id: 'referrer-1', referralCode: 'ABCD2345' }));

    const user = await usersService.create('new@example.com', 'hash', 'abcd2345');

    expect(user.referredById).toBe('referrer-1');
  });

  it('records the referrer for a first-time Google user', async () => {
    const { usersService, repository } = buildUsersService();
    repository.rows.push(buildUser({ id: 'referrer-1', referralCode: 'ABCD2345' }));

    const user = await usersService.linkOrCreateGoogleUser('google-1', 'new@example.com', 'ABCD2345');

    expect(user.referredById).toBe('referrer-1');
  });

  it('ignores a referral code when a Google sign-in links an existing account', async () => {
    const { usersService, repository } = buildUsersService();
    repository.rows.push(buildUser({ id: 'referrer-1', email: 'ref@example.com', referralCode: 'ABCD2345' }));
    repository.rows.push(buildUser({ id: 'user-2', email: 'buyer@example.com', referralCode: 'WXYZ6789' }));

    const user = await usersService.linkOrCreateGoogleUser('google-1', 'buyer@example.com', 'ABCD2345');

    expect(user.id).toBe('user-2');
    expect(user.referredById).toBeNull();
  });

  it('rejects an unknown referral code without creating the account', async () => {
    const { usersService, repository } = buildUsersService();

    await expect(usersService.create('new@example.com', 'hash', 'NOPE2345')).rejects.toBeInstanceOf(
      InvalidReferralCodeError,
    );
    expect(repository.rows).toHaveLength(0);
  });

  it('reports the code and how many people signed up with it', async () => {
    const { usersService, repository } = buildUsersService();
    repository.rows.push(buildUser({ id: 'referrer-1', referralCode: 'ABCD2345' }));
    repository.rows.push(buildUser({ id: 'user-2', referredById: 'referrer-1' }));
    repository.rows.push(buildUser({ id: 'user-3', referredById: 'referrer-1' }));
    repository.rows.push(buildUser({ id: 'user-4', referredById: null }));

    await expect(usersService.getReferralSummary('referrer-1')).resolves.toEqual({
      referralCode: 'ABCD2345',
      referredCount: 2,
    });
  });
});

describe('UsersService.updateRole', () => {
  it('changes the role and reports the before/after values', async () => {
    const { usersService, repository } = buildUsersService();
    repository.rows.push(buildUser({ id: 'user-1', role: UserRole.USER }));

    const result = await usersService.updateRole('user-1', UserRole.ARBITER);

    expect(result).toEqual({ before: UserRole.USER, after: UserRole.ARBITER });
    expect(repository.rows[0].role).toBe(UserRole.ARBITER);
  });

  it('throws when the user does not exist', async () => {
    const { usersService } = buildUsersService();

    await expect(usersService.updateRole('missing', UserRole.ADMIN)).rejects.toThrow(
      'User not found',
    );
  });
});

describe('UsersService.updateStatus', () => {
  it('suspends an active user and reports the before/after values', async () => {
    const { usersService, repository } = buildUsersService();
    repository.rows.push(buildUser({ id: 'user-1', status: UserStatus.ACTIVE }));

    const result = await usersService.updateStatus('user-1', UserStatus.SUSPENDED);

    expect(result).toEqual({ before: UserStatus.ACTIVE, after: UserStatus.SUSPENDED });
    expect(repository.rows[0].status).toBe(UserStatus.SUSPENDED);
  });

  it('throws when the user does not exist', async () => {
    const { usersService } = buildUsersService();

    await expect(usersService.updateStatus('missing', UserStatus.SUSPENDED)).rejects.toThrow(
      'User not found',
    );
  });
});

describe('UsersService.getById', () => {
  it('returns the user when found', async () => {
    const { usersService, repository } = buildUsersService();
    repository.rows.push(buildUser({ id: 'user-1' }));

    const user = await usersService.getById('user-1');

    expect(user.id).toBe('user-1');
  });

  it('throws NotFoundException when missing', async () => {
    const { usersService } = buildUsersService();

    await expect(usersService.getById('missing')).rejects.toThrow('User not found');
  });
});
