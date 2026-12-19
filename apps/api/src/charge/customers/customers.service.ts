import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  CustomerIdentity,
  CustomerRecordResponse,
  customerDetailsSchema,
  MAX_CUSTOMER_PHOTO_BYTES,
  PresignCustomerPhotoDto,
  PresignCustomerPhotoResponse,
  SaveCustomerRecordDto,
  SetPhoneWaiverDto,
} from '@mezzo/shared-types';
import { AuditService } from '../../platform/audit/audit.service';
import { AuthenticatedUser } from '../../platform/common/types/authenticated-user';
import { User } from '../../platform/database/entities/user.entity';
import { UserRole } from '../../platform/identity/users/entities/user-role.enum';
import { UsersService } from '../../platform/identity/users/users.service';
import { detectMime } from '../../platform/storage/detect-mime';
import { STORAGE_PROVIDER, StorageProvider } from '../../platform/storage/storage-provider.interface';
import { CustomerRecord } from '../database/entities/customer-record.entity';
import { PhoneVerificationWaiver } from '../database/entities/phone-verification-waiver.entity';
import { ShopsService } from '../shops/shops.service';
import {
  CustomerAccessDeniedError,
  CustomerPhotoRejectedError,
  CustomerPhotoRequiredError,
  InvalidCustomerPhotoKeyError,
} from './customers.errors';

const DETAIL_FIELDS = customerDetailsSchema.keyof().options;

@Injectable()
export class CustomersService {
  constructor(
    @InjectRepository(CustomerRecord)
    private readonly records: Repository<CustomerRecord>,
    @InjectRepository(PhoneVerificationWaiver)
    private readonly waivers: Repository<PhoneVerificationWaiver>,
    private readonly usersService: UsersService,
    private readonly shopsService: ShopsService,
    private readonly auditService: AuditService,
    @Inject(STORAGE_PROVIDER)
    private readonly storage: StorageProvider,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  hasRecord(userId: string): Promise<boolean> {
    return this.records.existsBy({ userId });
  }

  isPhoneVerificationWaived(userId: string): Promise<boolean> {
    return this.waivers.existsBy({ userId });
  }

  async getIdentity(actor: AuthenticatedUser, userId: string): Promise<CustomerIdentity> {
    await this.assertStaffAccess(actor);
    return this.buildIdentity(userId);
  }

  async presignPhoto(
    actor: AuthenticatedUser,
    userId: string,
    dto: PresignCustomerPhotoDto,
  ): Promise<PresignCustomerPhotoResponse> {
    await this.assertStaffAccess(actor);
    await this.usersService.getById(userId);

    const key = `${this.photoPrefix(userId)}${randomUUID()}`;
    const uploadUrl = await this.storage.getPresignedUploadUrl(key, dto.mimeType);
    return { uploadUrl, key };
  }

  async saveRecord(
    actor: AuthenticatedUser,
    userId: string,
    dto: SaveCustomerRecordDto,
  ): Promise<CustomerIdentity> {
    await this.assertStaffAccess(actor);
    await this.usersService.getById(userId);

    const { photo, ...details } = dto;
    if (photo) {
      await this.assertValidPhoto(userId, photo);
    }

    const replacedPhotoKey = await this.dataSource.transaction(async (manager) => {
      await manager.findOne(User, { where: { id: userId }, lock: { mode: 'pessimistic_write' } });
      const existing = await manager.findOne(CustomerRecord, { where: { userId } });
      const photoStorageKey = photo?.key ?? existing?.photoStorageKey;

      if (!photoStorageKey) {
        throw new CustomerPhotoRequiredError();
      }

      const photoChanged = existing?.photoStorageKey !== photoStorageKey;
      const changedFields = [
        ...DETAIL_FIELDS.filter((field) => (existing?.[field] ?? null) !== details[field]),
        ...(photoChanged ? ['photo'] : []),
      ];

      await manager.save(
        CustomerRecord,
        manager.create(CustomerRecord, {
          ...existing,
          ...details,
          userId,
          photoStorageKey,
          capturedById: existing ? existing.capturedById : actor.id,
          updatedById: actor.id,
        }),
      );

      await this.auditService.record(
        {
          actorId: actor.id,
          action: existing ? 'customer.record_updated' : 'customer.record_created',
          entityType: 'user',
          entityId: userId,
          after: { changedFields },
        },
        manager,
      );

      return existing && photoChanged ? existing.photoStorageKey : null;
    });

    if (replacedPhotoKey) {
      await this.storage.deleteObject(replacedPhotoKey).catch(() => undefined);
    }

    return this.buildIdentity(userId);
  }

  async setPhoneWaiver(
    actorId: string,
    userId: string,
    dto: SetPhoneWaiverDto,
  ): Promise<CustomerIdentity> {
    await this.usersService.getById(userId);

    await this.dataSource.transaction(async (manager) => {
      await manager.findOne(User, { where: { id: userId }, lock: { mode: 'pessimistic_write' } });
      const before = await manager.existsBy(PhoneVerificationWaiver, { userId });

      if (before === dto.waived) {
        return;
      }

      if (dto.waived) {
        await manager.insert(PhoneVerificationWaiver, { userId, waivedById: actorId });
      } else {
        await manager.delete(PhoneVerificationWaiver, { userId });
      }

      await this.auditService.record(
        {
          actorId,
          action: 'customer.phone_waiver_changed',
          entityType: 'user',
          entityId: userId,
          reason: dto.reason,
          before: { phoneVerificationWaived: before },
          after: { phoneVerificationWaived: dto.waived },
        },
        manager,
      );
    });

    return this.buildIdentity(userId);
  }

  async eraseRecord(userId: string): Promise<void> {
    const record = await this.records.findOne({ where: { userId } });
    if (!record) {
      return;
    }
    await this.storage.deleteObject(record.photoStorageKey);
    await this.records.delete({ userId });
  }

  private async buildIdentity(userId: string): Promise<CustomerIdentity> {
    const user = await this.usersService.getById(userId);
    const [record, phoneVerificationWaived, verification] = await Promise.all([
      this.records.findOne({ where: { userId } }),
      this.isPhoneVerificationWaived(userId),
      this.shopsService.getLatestVerification(userId),
    ]);

    return {
      userId: user.id,
      email: user.email,
      phone: user.phone,
      phoneVerified: user.phoneVerifiedAt !== null,
      phoneVerificationWaived,
      suggestedFullName: verification?.fullName ?? null,
      record: record ? await this.toRecordResponse(record) : null,
    };
  }

  private async toRecordResponse(record: CustomerRecord): Promise<CustomerRecordResponse> {
    const staffIds = [record.capturedById, record.updatedById].filter((id) => id !== null);
    const [photoUrl, emails] = await Promise.all([
      this.storage.getPresignedDownloadUrl(record.photoStorageKey),
      this.usersService.findEmailsByIds([...new Set(staffIds)]),
    ]);

    return {
      address: record.address,
      fullName: record.fullName,
      alternativePhone: record.alternativePhone,
      nextOfKinName: record.nextOfKinName,
      nextOfKinPhone: record.nextOfKinPhone,
      workplace: record.workplace,
      landmark: record.landmark,
      notes: record.notes,
      photoUrl,
      capturedBy: (record.capturedById && emails.get(record.capturedById)) || null,
      capturedAt: record.createdAt.toISOString(),
      updatedBy: (record.updatedById && emails.get(record.updatedById)) || null,
      updatedAt: record.updatedAt.toISOString(),
    };
  }

  private async assertStaffAccess(actor: AuthenticatedUser): Promise<void> {
    if (actor.role === UserRole.ADMIN) {
      return;
    }
    const shopIds = await this.shopsService.getStaffShopIds(actor.id);
    if (actor.role !== UserRole.STAFF || shopIds.length === 0) {
      throw new CustomerAccessDeniedError();
    }
  }

  private async assertValidPhoto(
    userId: string,
    photo: NonNullable<SaveCustomerRecordDto['photo']>,
  ): Promise<void> {
    if (!photo.key.startsWith(this.photoPrefix(userId))) {
      throw new InvalidCustomerPhotoKeyError();
    }

    const buffer = await this.storage.getObject(photo.key);
    const detectedMime = await detectMime(buffer);

    if (detectedMime !== photo.declaredMime || buffer.length > MAX_CUSTOMER_PHOTO_BYTES) {
      await this.storage.deleteObject(photo.key).catch(() => undefined);
      throw new CustomerPhotoRejectedError();
    }
  }

  private photoPrefix(userId: string): string {
    return `customers/${userId}/`;
  }
}
