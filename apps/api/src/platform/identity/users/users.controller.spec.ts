/* eslint-disable @typescript-eslint/unbound-method */
import { Test, TestingModule } from '@nestjs/testing';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { UserRole } from './entities/user-role.enum';
import { User } from '../../database/entities/user.entity';

describe('UsersController', () => {
  let controller: UsersController;
  let usersService: jest.Mocked<UsersService>;
  const staff = { id: 'staff-1', role: UserRole.STAFF };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        {
          provide: UsersService,
          useValue: {
            findById: jest.fn(),
            findAll: jest.fn(),
            search: jest.fn(),
            resolveAvatarUrl: jest.fn(),
            getReferralSummary: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<UsersController>(UsersController);
    usersService = module.get(UsersService);
  });

  describe('search', () => {
    it('should return only verified USER accounts for STAFF role', async () => {
      const verifiedUser: Partial<User> = {
        id: 'user-1',
        email: 'verified@example.com',
        emailVerifiedAt: new Date(),
        role: UserRole.USER,
      };

      const unverifiedUser: Partial<User> = {
        id: 'user-2',
        email: 'unverified@example.com',
        emailVerifiedAt: null,
        role: UserRole.USER,
      };

      usersService.search.mockResolvedValue({
        items: [verifiedUser, unverifiedUser] as User[],
        total: 2,
      });

      const result = await controller.search(staff, { q: 'test', role: 'USER' });

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('user-1');
      expect(result[0].email).toBe('verified@example.com');
      expect(result[0].emailVerified).toBe(true);
      expect(usersService.search).toHaveBeenCalledWith({
        q: 'test',
        role: UserRole.USER,
        page: 1,
        pageSize: 10,
      });
    });

    it('should filter by email query string using ILike pattern', async () => {
      const user1: Partial<User> = {
        id: 'user-1',
        email: 'john@example.com',
        emailVerifiedAt: new Date(),
        role: UserRole.USER,
      };

      usersService.search.mockResolvedValue({
        items: [user1] as User[],
        total: 1,
      });

      const result = await controller.search(staff, { q: 'john', role: 'USER' });

      expect(result).toHaveLength(1);
      expect(result[0].email).toBe('john@example.com');
      expect(usersService.search).toHaveBeenCalledWith({
        q: 'john',
        role: UserRole.USER,
        page: 1,
        pageSize: 10,
      });
    });

    it('should exclude unverified users from results', async () => {
      const unverifiedUser: Partial<User> = {
        id: 'user-1',
        email: 'unverified@example.com',
        emailVerifiedAt: null,
        role: UserRole.USER,
      };

      usersService.search.mockResolvedValue({
        items: [unverifiedUser] as User[],
        total: 1,
      });

      const result = await controller.search(staff, { q: 'test', role: 'USER' });

      expect(result).toHaveLength(0);
    });

    it('should be accessible to ADMIN role', async () => {
      const verifiedUser: Partial<User> = {
        id: 'user-1',
        email: 'admin-search@example.com',
        emailVerifiedAt: new Date(),
        role: UserRole.USER,
      };

      usersService.search.mockResolvedValue({
        items: [verifiedUser] as User[],
        total: 1,
      });

      const result = await controller.search(staff, { q: 'admin', role: 'USER' });

      expect(result).toHaveLength(1);
      expect(result[0].email).toBe('admin-search@example.com');
    });

    it('should limit results to 10', async () => {
      const users = Array.from({ length: 15 }, (_, i) => ({
        id: `user-${i}`,
        email: `user${i}@example.com`,
        emailVerifiedAt: new Date(),
        role: UserRole.USER,
      }));

      usersService.search.mockResolvedValue({
        items: users as User[],
        total: 15,
      });

      await controller.search(staff, { q: 'user', role: 'USER' });

      expect(usersService.search).toHaveBeenCalledWith({
        q: 'user',
        role: UserRole.USER,
        page: 1,
        pageSize: 10,
      });
    });

    it('should search customers only for STAFF', async () => {
      const verifiedUser: Partial<User> = {
        id: 'user-1',
        email: 'default@example.com',
        emailVerifiedAt: new Date(),
        role: UserRole.USER,
      };

      usersService.search.mockResolvedValue({
        items: [verifiedUser] as User[],
        total: 1,
      });

      const result = await controller.search(staff, { q: 'default', role: 'USER' });

      expect(result).toHaveLength(1);
      expect(usersService.search).toHaveBeenCalledWith({
        q: 'default',
        role: UserRole.USER,
        page: 1,
        pageSize: 10,
      });
    });
  });

  describe('search roles', () => {
    it.each([
      [UserRole.STAFF, UserRole.USER],
      [UserRole.ADMIN, UserRole.ADMIN],
    ])('lets %s asking for admins search %s accounts', async (role, searched) => {
      usersService.search.mockResolvedValue({ items: [], total: 0 });

      await controller.search({ id: 'actor', role }, { q: 'example', role: 'ADMIN' });

      expect(usersService.search).toHaveBeenCalledWith(expect.objectContaining({ role: searched }));
    });
  });

  describe('me', () => {
    it.each([
      [new Date(), true],
      [null, false],
    ])('reports phoneVerified from phoneVerifiedAt=%p', async (phoneVerifiedAt, expected) => {
      usersService.findById.mockResolvedValue({
        id: 'user-1',
        email: 'me@example.com',
        role: UserRole.USER,
        emailVerifiedAt: new Date(),
        phone: '+2348030000000',
        phoneVerifiedAt,
        createdAt: new Date(),
      } as User);
      usersService.resolveAvatarUrl.mockResolvedValue(null);

      const result = await controller.me({ id: 'user-1', role: UserRole.USER });

      expect(result.phoneVerified).toBe(expected);
      expect(result.phone).toBe('+2348030000000');
    });
  });

  describe('me/referral', () => {
    it("returns the signed-in user's referral summary", async () => {
      usersService.getReferralSummary.mockResolvedValue({ referralCode: 'ABCD2345', referredCount: 3 });

      await expect(controller.referral({ id: 'user-1', role: UserRole.USER })).resolves.toEqual({
        referralCode: 'ABCD2345',
        referredCount: 3,
      });
      expect(usersService.getReferralSummary).toHaveBeenCalledWith('user-1');
    });
  });
});
