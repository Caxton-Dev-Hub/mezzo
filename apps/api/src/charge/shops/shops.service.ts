import { randomUUID } from 'node:crypto';
import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DataSource, In, Repository } from 'typeorm';
import { Accessory } from '../database/entities/accessory.entity';
import { AccessorySale } from '../database/entities/accessory-sale.entity';
import { Powerbank } from '../database/entities/powerbank.entity';
import { Rental, RentalStatus } from '../database/entities/rental.entity';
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
  ShopHasOpenRentalsError,
  ShopNotFoundError,
  VerificationNotFoundError,
  VerificationNotPendingError,
  VerificationAlreadyExistsError,
  StaffRoleRequiredError,
  InvalidVerificationPhotoKeyError,
} from './shops.errors';
import {
  type DeleteShopResponse,
  type PresignVerificationPhotoDto,
  type PresignVerificationPhotoResponse,
} from '@mezzo/shared-types';
import { STORAGE_PROVIDER, StorageProvider } from '../../platform/storage/storage-provider.interface';
import { AuthenticatedUser } from '../../platform/common/types/authenticated-user';
import {
  CreateShopDto,
  DeleteShopDto,
  SubmitVerificationDto,
  ReviewVerificationDto,
} from './dto/shops.schemas';

@Injectable()
export class ShopsService {
  constructor(
    @InjectRepository(Shop)
    private readonly shops: Repository<Shop>,
    @InjectRepository(StaffAssignment)
    private readonly staffAssignments: Repository<StaffAssignment>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(VerificationSubmission)
    private readonly verificationSubmissions: Repository<VerificationSubmission>,
    private readonly auditService: AuditService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(STORAGE_PROVIDER)
    private readonly storage: StorageProvider,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  async createShop(dto: CreateShopDto): Promise<Shop> {
    const shop = this.shops.create({
      name: dto.name,
      location: dto.location,
    });
    return this.shops.save(shop);
  }

  async listShops(actor: AuthenticatedUser): Promise<Shop[]> {
    if (actor.role === UserRole.STAFF) {
      const shopIds = await this.getStaffShopIds(actor.id);
      if (shopIds.length === 0) {
        return [];
      }
      return this.shops.find({ where: { id: In(shopIds) }, order: { createdAt: 'DESC' } });
    }
    return this.shops.find({
      order: { createdAt: 'DESC' },
    });
  }

  async listDirectory(): Promise<Shop[]> {
    return this.shops.find({ order: { name: 'ASC' } });
  }

  async getShop(id: string): Promise<Shop> {
    const shop = await this.shops.findOne({ where: { id } });
    if (!shop) {
      throw new ShopNotFoundError(id);
    }
    return shop;
  }

  async deleteShop(actorId: string, id: string, dto: DeleteShopDto): Promise<DeleteShopResponse> {
    return this.dataSource.transaction(async (manager) => {
      const lock = { mode: 'pessimistic_write' } as const;
      await manager.find(Powerbank, { where: { shopId: id }, order: { id: 'ASC' }, lock });
      await manager.find(Accessory, { where: { shopId: id }, order: { id: 'ASC' }, lock });
      const shop = await manager.findOne(Shop, { where: { id }, lock });

      if (!shop) {
        throw new ShopNotFoundError(id);
      }

      const openRentals = await manager.count(Rental, {
        where: { shopId: id, status: In([RentalStatus.ACTIVE, RentalStatus.OVERDUE]) },
      });

      if (openRentals > 0) {
        throw new ShopHasOpenRentalsError(openRentals);
      }

      const accessorySales = await manager.delete(AccessorySale, { shopId: id });
      const rentals = await manager.delete(Rental, { shopId: id });
      const powerbanks = await manager.delete(Powerbank, { shopId: id });
      const accessories = await manager.delete(Accessory, { shopId: id });
      const staffAssignments = await manager.delete(StaffAssignment, { shopId: id });
      await manager.delete(Shop, { id });

      const deleted: DeleteShopResponse = {
        powerbanks: powerbanks.affected ?? 0,
        rentals: rentals.affected ?? 0,
        accessories: accessories.affected ?? 0,
        accessorySales: accessorySales.affected ?? 0,
        staffAssignments: staffAssignments.affected ?? 0,
      };

      await this.auditService.record(
        {
          actorId,
          action: 'shop.deleted',
          entityType: 'Shop',
          entityId: id,
          reason: dto.reason,
          before: { name: shop.name, location: shop.location },
          after: { deleted },
        },
        manager,
      );

      return deleted;
    });
  }

  async assignStaff(shopId: string, userId: string): Promise<StaffAssignment> {
    const shop = await this.getShop(shopId);
    await this.getUserForAssignment(userId);

    const existing = await this.staffAssignments.findOne({
      where: { shopId: shop.id, userId },
    });

    if (existing) {
      return existing;
    }

    const assignment = this.staffAssignments.create({
      shopId: shop.id,
      userId,
    });

    return this.staffAssignments.save(assignment);
  }

  async getUserForAssignment(userId: string): Promise<User> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user || user.role !== UserRole.STAFF || !user.emailVerifiedAt) {
      throw new StaffRoleRequiredError();
    }
    return user;
  }

  async getShopStaff(shopId: string): Promise<Array<{ assignment: StaffAssignment; user: User }>> {
    await this.getShop(shopId);

    const assignments = await this.staffAssignments.find({
      where: { shopId },
      order: { createdAt: 'ASC' },
    });

    const userIds = assignments.map((a) => a.userId);
    if (userIds.length === 0) {
      return [];
    }

    const users = await this.users.find({
      where: { id: In(userIds) },
    });

    const userMap = new Map(users.map((u) => [u.id, u]));

    return assignments
      .map((assignment) => {
        const user = userMap.get(assignment.userId);
        return user ? { assignment, user } : null;
      })
      .filter((item): item is { assignment: StaffAssignment; user: User } => item !== null);
  }

  async removeStaff(shopId: string, userId: string): Promise<void> {
    const shop = await this.getShop(shopId);

    await this.staffAssignments.delete({
      shopId: shop.id,
      userId,
    });
  }

  async getStaffShopIds(userId: string): Promise<string[]> {
    const assignments = await this.staffAssignments.find({
      where: { userId },
      select: ['shopId'],
    });

    return assignments.map((a) => a.shopId);
  }

  async submitVerification(
    userId: string,
    dto: SubmitVerificationDto,
  ): Promise<VerificationSubmission> {
    const existing = await this.verificationSubmissions.findOne({
      where: {
        userId,
        status: In([VerificationSubmissionStatus.PENDING, VerificationSubmissionStatus.APPROVED]),
      },
    });

    if (existing) {
      throw new VerificationAlreadyExistsError();
    }

    if (!dto.photoStorageKey.startsWith(`verifications/${userId}/`)) {
      throw new InvalidVerificationPhotoKeyError();
    }

    const submission = this.verificationSubmissions.create({
      userId,
      fullName: dto.fullName,
      phoneNumber: dto.phoneNumber,
      photoStorageKey: dto.photoStorageKey,
      status: VerificationSubmissionStatus.PENDING,
      submittedAt: new Date(),
      reviewedAt: null,
      reviewedBy: null,
      reviewNotes: null,
    });

    return this.verificationSubmissions.save(submission);
  }

  async presignVerificationPhoto(
    userId: string,
    dto: PresignVerificationPhotoDto,
  ): Promise<PresignVerificationPhotoResponse> {
    const key = `verifications/${userId}/${randomUUID()}`;
    const uploadUrl = await this.storage.getPresignedUploadUrl(key, dto.mimeType);
    return { uploadUrl, key };
  }

  async getLatestVerification(userId: string): Promise<VerificationSubmission | null> {
    return this.verificationSubmissions.findOne({
      where: { userId },
      order: { submittedAt: 'DESC' },
    });
  }

  async listVerificationSubmissions(
    status?: VerificationSubmissionStatus,
  ): Promise<VerificationSubmission[]> {
    return this.verificationSubmissions.find({
      where: status ? { status } : {},
      order: { submittedAt: 'DESC' },
    });
  }

  async getVerification(id: string): Promise<VerificationSubmission> {
    const verification = await this.verificationSubmissions.findOne({ where: { id } });
    if (!verification) {
      throw new VerificationNotFoundError(id);
    }
    return verification;
  }

  async getVerificationPhotoKey(
    id: string,
    requestingUserId: string,
    requestingRole: UserRole,
  ): Promise<string> {
    const verification = await this.getVerification(id);

    if (requestingRole === UserRole.ADMIN) {
      return verification.photoStorageKey;
    }

    if (requestingRole === UserRole.STAFF) {
      const shopIds = await this.getStaffShopIds(requestingUserId);
      if (shopIds.length > 0) {
        return verification.photoStorageKey;
      }
    }

    throw new ForbiddenException('Access to verification photo denied');
  }

  async approveVerification(
    actorId: string,
    id: string,
    dto?: ReviewVerificationDto,
  ): Promise<VerificationSubmission> {
    const verification = await this.getVerification(id);

    if (verification.status !== VerificationSubmissionStatus.PENDING) {
      throw new VerificationNotPendingError();
    }

    verification.status = VerificationSubmissionStatus.APPROVED;
    verification.reviewedAt = new Date();
    verification.reviewedBy = actorId;
    verification.reviewNotes = dto?.notes ?? null;

    const saved = await this.verificationSubmissions.save(verification);

    await this.auditService.record({
      actorId,
      action: 'verification.approved',
      entityType: 'VerificationSubmission',
      entityId: verification.id,
      reason: dto?.notes,
      before: { status: VerificationSubmissionStatus.PENDING },
      after: { status: VerificationSubmissionStatus.APPROVED },
    });

    this.eventEmitter.emit('verification.approved', {
      verificationId: verification.id,
      userId: verification.userId,
      reviewNotes: verification.reviewNotes,
    });

    return saved;
  }

  async rejectVerification(
    actorId: string,
    id: string,
    dto?: ReviewVerificationDto,
  ): Promise<VerificationSubmission> {
    const verification = await this.getVerification(id);

    if (verification.status !== VerificationSubmissionStatus.PENDING) {
      throw new VerificationNotPendingError();
    }

    verification.status = VerificationSubmissionStatus.REJECTED;
    verification.reviewedAt = new Date();
    verification.reviewedBy = actorId;
    verification.reviewNotes = dto?.notes ?? null;

    const saved = await this.verificationSubmissions.save(verification);

    await this.auditService.record({
      actorId,
      action: 'verification.rejected',
      entityType: 'VerificationSubmission',
      entityId: verification.id,
      reason: dto?.notes,
      before: { status: VerificationSubmissionStatus.PENDING },
      after: { status: VerificationSubmissionStatus.REJECTED },
    });

    this.eventEmitter.emit('verification.rejected', {
      verificationId: verification.id,
      userId: verification.userId,
      reviewNotes: verification.reviewNotes,
    });

    return saved;
  }
}
