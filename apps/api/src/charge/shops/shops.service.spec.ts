/* eslint-disable @typescript-eslint/unbound-method */
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ShopsService } from './shops.service';
import { Accessory } from '../database/entities/accessory.entity';
import { AccessorySale } from '../database/entities/accessory-sale.entity';
import { Powerbank } from '../database/entities/powerbank.entity';
import { Rental } from '../database/entities/rental.entity';
import { Shop } from '../database/entities/shop.entity';
import { StaffAssignment } from '../database/entities/staff-assignment.entity';
import { User } from '../../platform/database/entities/user.entity';
import {
  VerificationSubmission,
  VerificationSubmissionStatus,
} from '../database/entities/verification-submission.entity';
import { AuditService } from '../../platform/audit/audit.service';
import { UserRole } from '../../platform/identity/users/entities/user-role.enum';
import {
  VerificationNotPendingError,
  VerificationAlreadyExistsError,
  InvalidVerificationPhotoKeyError,
  StaffRoleRequiredError,
  ShopHasOpenRentalsError,
  ShopNotFoundError,
} from './shops.errors';
import { STORAGE_PROVIDER, StorageProvider } from '../../platform/storage/storage-provider.interface';

describe('ShopsService', () => {
  let service: ShopsService;
  let shopsRepo: jest.Mocked<Repository<Shop>>;
  let staffAssignmentsRepo: jest.Mocked<Repository<StaffAssignment>>;
  let usersRepo: jest.Mocked<Repository<User>>;
  let verificationsRepo: jest.Mocked<Repository<VerificationSubmission>>;
  let auditService: jest.Mocked<AuditService>;
  let storage: jest.Mocked<StorageProvider>;
  const manager = { find: jest.fn(), findOne: jest.fn(), count: jest.fn(), delete: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ShopsService,
        {
          provide: getRepositoryToken(Shop),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            find: jest.fn(),
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(StaffAssignment),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            find: jest.fn(),
            findOne: jest.fn(),
            delete: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(User),
          useValue: {
            find: jest.fn(),
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(VerificationSubmission),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            find: jest.fn(),
            findOne: jest.fn(),
          },
        },
        {
          provide: AuditService,
          useValue: {
            record: jest.fn(),
          },
        },
        {
          provide: EventEmitter2,
          useValue: {
            emit: jest.fn(),
          },
        },
        {
          provide: DataSource,
          useValue: { transaction: jest.fn() },
        },
        {
          provide: STORAGE_PROVIDER,
          useValue: {
            getPresignedUploadUrl: jest.fn(),
            getPresignedDownloadUrl: jest.fn(),
            readUpload: jest.fn(),
            deleteObject: jest.fn(),
          },
        },
      ],
    }).compile();

    jest.resetAllMocks();
    module
      .get<{ transaction: jest.Mock }>(DataSource)
      .transaction.mockImplementation((work: (tx: typeof manager) => Promise<unknown>) => work(manager));

    service = module.get<ShopsService>(ShopsService);
    shopsRepo = module.get(getRepositoryToken(Shop));
    staffAssignmentsRepo = module.get(getRepositoryToken(StaffAssignment));
    usersRepo = module.get(getRepositoryToken(User));
    verificationsRepo = module.get(getRepositoryToken(VerificationSubmission));
    auditService = module.get(AuditService);
    storage = module.get(STORAGE_PROVIDER);
  });

  describe('createShop', () => {
    it('should create a shop entity', async () => {
      const dto = { name: 'Test Shop', location: 'Test Location' };
      const shop = { id: 'shop-id', ...dto, createdAt: new Date(), updatedAt: new Date() };

      shopsRepo.create.mockReturnValue(shop);
      shopsRepo.save.mockResolvedValue(shop);

      const result = await service.createShop(dto);

      expect(result).toEqual(shop);
      expect(shopsRepo.create).toHaveBeenCalledWith(dto);
      expect(shopsRepo.save).toHaveBeenCalledWith(shop);
    });
  });

  describe('deleteShop', () => {
    const shop = { id: 'shop-id', name: 'Yaba', location: 'Lagos' } as Shop;

    it('deletes children before the shop and audits the counts in the same transaction', async () => {
      manager.findOne.mockResolvedValue(shop);
      manager.count.mockResolvedValue(0);
      manager.delete.mockResolvedValue({ affected: 2 });

      const result = await service.deleteShop('admin-id', 'shop-id', { reason: 'Closed down' });

      const deleted = { powerbanks: 2, rentals: 2, accessories: 2, accessorySales: 2, staffAssignments: 2 };
      expect(result).toEqual(deleted);
      expect(manager.delete.mock.calls.map(([entity]: unknown[]) => entity)).toEqual([
        AccessorySale,
        Rental,
        Powerbank,
        Accessory,
        StaffAssignment,
        Shop,
      ]);
      expect(auditService.record).toHaveBeenCalledWith(
        {
          actorId: 'admin-id',
          action: 'shop.deleted',
          entityType: 'Shop',
          entityId: 'shop-id',
          reason: 'Closed down',
          before: { name: 'Yaba', location: 'Lagos' },
          after: { deleted },
        },
        manager,
      );
    });

    it('refuses while a rental is still out', async () => {
      manager.findOne.mockResolvedValue(shop);
      manager.count.mockResolvedValue(1);

      await expect(service.deleteShop('admin-id', 'shop-id', { reason: 'Closed' })).rejects.toThrow(
        ShopHasOpenRentalsError,
      );
      expect(manager.delete).not.toHaveBeenCalled();
    });

    it('reports a shop that does not exist', async () => {
      manager.findOne.mockResolvedValue(null);

      await expect(service.deleteShop('admin-id', 'shop-id', { reason: 'Closed' })).rejects.toThrow(
        ShopNotFoundError,
      );
    });
  });

  describe('getStaffShopIds', () => {
    it('should return correct shops for staff user', async () => {
      const userId = 'user-id';
      const assignments = [
        { id: 'a1', userId, shopId: 'shop-1', createdAt: new Date() },
        { id: 'a2', userId, shopId: 'shop-2', createdAt: new Date() },
      ] as StaffAssignment[];

      staffAssignmentsRepo.find.mockResolvedValue(assignments);

      const result = await service.getStaffShopIds(userId);

      expect(result).toEqual(['shop-1', 'shop-2']);
      expect(staffAssignmentsRepo.find).toHaveBeenCalledWith({
        where: { userId },
        select: ['shopId'],
      });
    });

    it('should return empty array if no assignments', async () => {
      staffAssignmentsRepo.find.mockResolvedValue([]);

      const result = await service.getStaffShopIds('user-id');

      expect(result).toEqual([]);
    });
  });

  describe('submitVerification', () => {
    it('should enforce one PENDING per user', async () => {
      const userId = 'user-id';
      const dto = {
        fullName: 'John Doe',
        phoneNumber: '1234567890',
        photoStorageKey: 'key',
      };

      verificationsRepo.findOne.mockResolvedValue({
        id: 'v1',
        userId,
        status: VerificationSubmissionStatus.PENDING,
      } as VerificationSubmission);

      await expect(service.submitVerification(userId, dto)).rejects.toThrow(
        VerificationAlreadyExistsError,
      );
    });

    it('should enforce one APPROVED per user', async () => {
      const userId = 'user-id';
      const dto = {
        fullName: 'John Doe',
        phoneNumber: '1234567890',
        photoStorageKey: 'key',
      };

      verificationsRepo.findOne.mockResolvedValue({
        id: 'v1',
        userId,
        status: VerificationSubmissionStatus.APPROVED,
      } as VerificationSubmission);

      await expect(service.submitVerification(userId, dto)).rejects.toThrow(
        VerificationAlreadyExistsError,
      );
    });

    it('should create verification if no PENDING or APPROVED exists', async () => {
      const userId = 'user-id';
      const dto = {
        fullName: 'John Doe',
        phoneNumber: '1234567890',
        photoStorageKey: `verifications/${userId}/photo`,
      };

      verificationsRepo.findOne.mockResolvedValue(null);
      verificationsRepo.create.mockReturnValue({
        ...dto,
        userId,
        status: VerificationSubmissionStatus.PENDING,
      } as VerificationSubmission);
      verificationsRepo.save.mockResolvedValue({
        id: 'v1',
        ...dto,
        userId,
        status: VerificationSubmissionStatus.PENDING,
        submittedAt: new Date(),
      } as VerificationSubmission);

      const result = await service.submitVerification(userId, dto);

      expect(result.status).toBe(VerificationSubmissionStatus.PENDING);
      expect(verificationsRepo.save).toHaveBeenCalled();
    });

    it('rejects a photo key that was not issued to this user', async () => {
      verificationsRepo.findOne.mockResolvedValue(null);

      await expect(
        service.submitVerification('user-id', {
          fullName: 'John Doe',
          phoneNumber: '1234567890',
          photoStorageKey: 'verifications/someone-else/photo',
        }),
      ).rejects.toThrow(InvalidVerificationPhotoKeyError);
      expect(verificationsRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('presignVerificationPhoto', () => {
    it('issues an upload URL under the user\'s own key prefix', async () => {
      storage.getPresignedUploadUrl.mockResolvedValue('https://storage.example/upload');

      const result = await service.presignVerificationPhoto('user-id', { mimeType: 'image/jpeg' });

      expect(result.uploadUrl).toBe('https://storage.example/upload');
      expect(result.key).toMatch(/^verifications\/user-id\/[0-9a-f-]{36}$/);
      expect(storage.getPresignedUploadUrl).toHaveBeenCalledWith(result.key, 'image/jpeg');
    });
  });

  describe('listShops', () => {
    it('limits staff to the shops they are assigned to', async () => {
      staffAssignmentsRepo.find.mockResolvedValue([{ shopId: 'shop-a' } as StaffAssignment]);
      shopsRepo.find.mockResolvedValue([]);

      await service.listShops({ id: 'staff-id', role: UserRole.STAFF });

      expect(shopsRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: expect.objectContaining({ _value: ['shop-a'] }) as unknown } }),
      );
    });
  });

  describe('assignStaff', () => {
    it('refuses users who do not hold the STAFF role', async () => {
      shopsRepo.findOne.mockResolvedValue({ id: 'shop-id' } as Shop);
      usersRepo.findOne.mockResolvedValue({
        id: 'user-id',
        role: UserRole.USER,
        emailVerifiedAt: new Date(),
      } as User);

      await expect(service.assignStaff('shop-id', 'user-id')).rejects.toThrow(StaffRoleRequiredError);
      expect(staffAssignmentsRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('approveVerification', () => {
    it('should transition status to APPROVED and record audit event', async () => {
      const actorId = 'admin-id';
      const verificationId = 'v1';
      const verification = {
        id: verificationId,
        userId: 'user-id',
        status: VerificationSubmissionStatus.PENDING,
        fullName: 'John Doe',
        phoneNumber: '123',
        photoStorageKey: 'key',
        submittedAt: new Date(),
        reviewedAt: null,
        reviewedBy: null,
        reviewNotes: null,
      } as VerificationSubmission;

      verificationsRepo.findOne.mockResolvedValue(verification);
      verificationsRepo.save.mockImplementation((entity) => Promise.resolve(entity as VerificationSubmission));
      auditService.record.mockResolvedValue({} as never);

      const result = await service.approveVerification(actorId, verificationId, {
        notes: 'Approved',
      });

      expect(result.status).toBe(VerificationSubmissionStatus.APPROVED);
      expect(result.reviewedBy).toBe(actorId);
      expect(result.reviewNotes).toBe('Approved');
      expect(auditService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId,
          action: 'verification.approved',
          entityType: 'VerificationSubmission',
          entityId: verificationId,
        }),
      );
    });

    it('should throw if verification is not PENDING', async () => {
      const verification = {
        id: 'v1',
        status: VerificationSubmissionStatus.APPROVED,
      } as VerificationSubmission;

      verificationsRepo.findOne.mockResolvedValue(verification);

      await expect(service.approveVerification('admin', 'v1')).rejects.toThrow(
        VerificationNotPendingError,
      );
    });
  });

  describe('getVerificationPhotoKey', () => {
    it('should return photoStorageKey for ADMIN', async () => {
      const verification = {
        id: 'v1',
        photoStorageKey: 'photo-key',
      } as VerificationSubmission;

      verificationsRepo.findOne.mockResolvedValue(verification);

      const result = await service.getVerificationPhotoKey('v1', 'admin-id', UserRole.ADMIN);

      expect(result).toBe('photo-key');
    });

    it('should return photoStorageKey for STAFF assigned to any shop', async () => {
      const verification = {
        id: 'v1',
        photoStorageKey: 'photo-key',
      } as VerificationSubmission;

      verificationsRepo.findOne.mockResolvedValue(verification);
      staffAssignmentsRepo.find.mockResolvedValue([
        { shopId: 'shop-1' } as StaffAssignment,
      ]);

      const result = await service.getVerificationPhotoKey('v1', 'staff-id', UserRole.STAFF);

      expect(result).toBe('photo-key');
    });

    it('should deny access for non-ADMIN non-STAFF', async () => {
      const verification = {
        id: 'v1',
        photoStorageKey: 'photo-key',
      } as VerificationSubmission;

      verificationsRepo.findOne.mockResolvedValue(verification);

      await expect(
        service.getVerificationPhotoKey('v1', 'user-id', UserRole.USER),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should deny access for STAFF not assigned to any shop', async () => {
      const verification = {
        id: 'v1',
        photoStorageKey: 'photo-key',
      } as VerificationSubmission;

      verificationsRepo.findOne.mockResolvedValue(verification);
      staffAssignmentsRepo.find.mockResolvedValue([]);

      await expect(
        service.getVerificationPhotoKey('v1', 'staff-id', UserRole.STAFF),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('getShopStaff', () => {
    it('should return staff assignments with user details', async () => {
      const shopId = 'shop-id';
      const shop = { id: shopId, name: 'Test Shop', location: 'Test Location' } as Shop;
      const assignments = [
        { id: 'a1', userId: 'user-1', shopId, createdAt: new Date() },
        { id: 'a2', userId: 'user-2', shopId, createdAt: new Date() },
      ] as StaffAssignment[];
      const users = [
        { id: 'user-1', email: 'user1@test.com', role: UserRole.STAFF },
        { id: 'user-2', email: 'user2@test.com', role: UserRole.USER },
      ] as User[];

      shopsRepo.findOne.mockResolvedValue(shop);
      staffAssignmentsRepo.find.mockResolvedValue(assignments);
      usersRepo.find.mockResolvedValue(users);

      const result = await service.getShopStaff(shopId);

      expect(result).toHaveLength(2);
      expect(result[0].assignment.id).toBe('a1');
      expect(result[0].user.email).toBe('user1@test.com');
      expect(result[1].assignment.id).toBe('a2');
      expect(result[1].user.email).toBe('user2@test.com');
    });

    it('should return empty array when no staff assigned', async () => {
      const shopId = 'shop-id';
      const shop = { id: shopId, name: 'Test Shop', location: 'Test Location' } as Shop;

      shopsRepo.findOne.mockResolvedValue(shop);
      staffAssignmentsRepo.find.mockResolvedValue([]);

      const result = await service.getShopStaff(shopId);

      expect(result).toEqual([]);
    });
  });
});
