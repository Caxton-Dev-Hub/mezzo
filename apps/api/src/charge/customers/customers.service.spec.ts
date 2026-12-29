import { DataSource, Repository } from 'typeorm';
import { SaveCustomerRecordDto } from '@mezzo/shared-types';
import { AuditService } from '../../platform/audit/audit.service';
import { UserRole } from '../../platform/identity/users/entities/user-role.enum';
import { UsersService } from '../../platform/identity/users/users.service';
import { CustomerRecord } from '../database/entities/customer-record.entity';
import { PhoneVerificationWaiver } from '../database/entities/phone-verification-waiver.entity';
import { ShopsService } from '../shops/shops.service';
import {
  CustomerAccessDeniedError,
  CustomerPhotoRejectedError,
  CustomerPhotoRequiredError,
  InvalidCustomerPhotoKeyError,
} from './customers.errors';
import { CustomersService } from './customers.service';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const CUSTOMER_ID = 'customer-1';
const NEW_KEY = `customers/${CUSTOMER_ID}/new`;
const OLD_KEY = `customers/${CUSTOMER_ID}/old`;
const staff = { id: 'staff-1', role: UserRole.STAFF };
const admin = { id: 'admin-1', role: UserRole.ADMIN };

const details = {
  address: '12 Herbert Macaulay Way',
  fullName: null,
  alternativePhone: null,
  nextOfKinName: null,
  nextOfKinPhone: null,
  workplace: null,
  landmark: null,
  notes: null,
};
const dto: SaveCustomerRecordDto = {
  ...details,
  photo: { key: NEW_KEY, declaredMime: 'image/png' },
};

function existingRecord(): CustomerRecord {
  return {
    ...details,
    userId: CUSTOMER_ID,
    photoStorageKey: OLD_KEY,
    capturedById: 'first-staff',
    updatedById: 'first-staff',
    createdAt: new Date('2026-12-01T10:00:00Z'),
    updatedAt: new Date('2026-12-01T10:00:00Z'),
  };
}

function buildHarness(options: { record?: CustomerRecord; waived?: boolean; shopIds?: string[] } = {}) {
  const record = options.record ?? null;
  const waived = options.waived ?? false;
  const manager = {
    findOne: jest.fn((entity: unknown) => Promise.resolve(entity === CustomerRecord ? record : {})),
    existsBy: jest.fn().mockResolvedValue(waived),
    create: jest.fn((_entity: unknown, value: unknown) => value),
    save: jest.fn(),
    insert: jest.fn(),
    delete: jest.fn(),
  };
  const recordsDelete = jest.fn();
  const readUpload = jest.fn().mockResolvedValue(PNG);
  const deleteObject = jest.fn().mockResolvedValue(undefined);
  const auditRecord = jest.fn();
  const service = new CustomersService(
    {
      findOne: jest.fn().mockResolvedValue(record),
      existsBy: jest.fn().mockResolvedValue(record !== null),
      delete: recordsDelete,
    } as unknown as Repository<CustomerRecord>,
    { existsBy: jest.fn().mockResolvedValue(waived) } as unknown as Repository<PhoneVerificationWaiver>,
    {
      getById: jest.fn().mockResolvedValue({
        id: CUSTOMER_ID,
        email: 'customer@example.com',
        phone: null,
        phoneVerifiedAt: null,
      }),
      findEmailsByIds: jest.fn().mockResolvedValue(new Map([['first-staff', 'first@example.com']])),
    } as unknown as UsersService,
    {
      getStaffShopIds: jest.fn().mockResolvedValue(options.shopIds ?? ['shop-1']),
      getLatestVerification: jest.fn().mockResolvedValue({ fullName: 'Ada Obi' }),
    } as unknown as ShopsService,
    { record: auditRecord } as unknown as AuditService,
    {
      readUpload,
      deleteObject,
      getPresignedUploadUrl: jest.fn().mockResolvedValue('https://storage/upload'),
      getPresignedDownloadUrl: jest.fn((key: string) => Promise.resolve(`https://storage/${key}`)),
    },
    {
      transaction: (work: (m: typeof manager) => Promise<unknown>) => work(manager),
    } as unknown as DataSource,
  );

  return { service, manager, recordsDelete, readUpload, deleteObject, auditRecord };
}

describe('CustomersService', () => {
  describe('getIdentity', () => {
    it('shows assigned staff the record and who captured it', async () => {
      const { service } = buildHarness({ record: existingRecord() });

      await expect(service.getIdentity(staff, CUSTOMER_ID)).resolves.toMatchObject({
        userId: CUSTOMER_ID,
        suggestedFullName: 'Ada Obi',
        phoneVerified: false,
        record: {
          address: details.address,
          photoUrl: `https://storage/${OLD_KEY}`,
          capturedBy: 'first@example.com',
        },
      });
    });

    it('refuses staff without a shop and plain customers', async () => {
      await expect(
        buildHarness({ shopIds: [] }).service.getIdentity(staff, CUSTOMER_ID),
      ).rejects.toThrow(CustomerAccessDeniedError);
      await expect(
        buildHarness().service.getIdentity({ id: CUSTOMER_ID, role: UserRole.USER }, CUSTOMER_ID),
      ).rejects.toThrow(CustomerAccessDeniedError);
    });

    it('lets an admin in without a shop', async () => {
      const { service } = buildHarness({ shopIds: [] });

      await expect(service.getIdentity(admin, CUSTOMER_ID)).resolves.toMatchObject({ record: null });
    });
  });

  it('presigns uploads under the customer’s own prefix', async () => {
    const { service } = buildHarness();

    const { key } = await service.presignPhoto(staff, CUSTOMER_ID, { mimeType: 'image/png' });

    expect(key.startsWith(`customers/${CUSTOMER_ID}/`)).toBe(true);
  });

  describe('saveRecord', () => {
    it('creates a record and audits field names without personal data', async () => {
      const { service, manager, auditRecord, deleteObject } = buildHarness();

      await service.saveRecord(staff, CUSTOMER_ID, dto);

      expect(manager.save).toHaveBeenCalledWith(
        CustomerRecord,
        expect.objectContaining({
          userId: CUSTOMER_ID,
          photoStorageKey: NEW_KEY,
          address: details.address,
          capturedById: staff.id,
          updatedById: staff.id,
        }),
      );
      expect(auditRecord).toHaveBeenCalledWith(
        {
          actorId: staff.id,
          action: 'customer.record_created',
          entityType: 'user',
          entityId: CUSTOMER_ID,
          after: { changedFields: ['address', 'photo'] },
        },
        manager,
      );
      expect(deleteObject).not.toHaveBeenCalled();
    });

    it('requires a photo the first time', async () => {
      const { service, manager } = buildHarness();

      await expect(
        service.saveRecord(staff, CUSTOMER_ID, { ...dto, photo: null }),
      ).rejects.toThrow(CustomerPhotoRequiredError);
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('keeps the photo and original staff member when only details change', async () => {
      const { service, manager, auditRecord, deleteObject } = buildHarness({ record: existingRecord() });

      await service.saveRecord(admin, CUSTOMER_ID, { ...dto, photo: null, landmark: 'Near the park' });

      expect(manager.save).toHaveBeenCalledWith(
        CustomerRecord,
        expect.objectContaining({
          photoStorageKey: OLD_KEY,
          capturedById: 'first-staff',
          updatedById: admin.id,
        }),
      );
      expect(auditRecord).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'customer.record_updated',
          after: { changedFields: ['landmark'] },
        }),
        manager,
      );
      expect(deleteObject).not.toHaveBeenCalled();
    });

    it('deletes the old photo once it is replaced', async () => {
      const { service, deleteObject } = buildHarness({ record: existingRecord() });

      await service.saveRecord(staff, CUSTOMER_ID, dto);

      expect(deleteObject).toHaveBeenCalledWith(OLD_KEY);
    });

    it('rejects a photo uploaded for someone else', async () => {
      const { service, readUpload } = buildHarness();

      await expect(
        service.saveRecord(staff, CUSTOMER_ID, {
          ...dto,
          photo: { key: 'customers/someone-else/photo', declaredMime: 'image/png' },
        }),
      ).rejects.toThrow(InvalidCustomerPhotoKeyError);
      expect(readUpload).not.toHaveBeenCalled();
    });

    it('rejects and removes a file that is not the declared image', async () => {
      const { service, readUpload, deleteObject } = buildHarness();
      readUpload.mockResolvedValue(Buffer.from('not an image'));

      await expect(service.saveRecord(staff, CUSTOMER_ID, dto)).rejects.toThrow(CustomerPhotoRejectedError);
      expect(deleteObject).toHaveBeenCalledWith(NEW_KEY);
    });
  });

  describe('setPhoneWaiver', () => {
    it.each([
      [true, 'insert'],
      [false, 'delete'],
    ] as const)('changes the waiver to %s and audits the reason', async (waived, operation) => {
      const { service, manager, auditRecord } = buildHarness({ waived: !waived });

      await service.setPhoneWaiver(admin.id, CUSTOMER_ID, { waived, reason: 'No SMS' });

      expect(manager[operation]).toHaveBeenCalledTimes(1);
      expect(auditRecord).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: admin.id,
          reason: 'No SMS',
          before: { phoneVerificationWaived: !waived },
          after: { phoneVerificationWaived: waived },
        }),
        manager,
      );
    });

    it('does nothing when the waiver is already in that state', async () => {
      const { service, manager, auditRecord } = buildHarness({ waived: true });

      await service.setPhoneWaiver(admin.id, CUSTOMER_ID, { waived: true, reason: 'Again' });

      expect(manager.insert).not.toHaveBeenCalled();
      expect(auditRecord).not.toHaveBeenCalled();
    });
  });

  describe('eraseRecord', () => {
    it('removes the photo and the record', async () => {
      const { service, deleteObject, recordsDelete } = buildHarness({ record: existingRecord() });

      await service.eraseRecord(CUSTOMER_ID);

      expect(deleteObject).toHaveBeenCalledWith(OLD_KEY);
      expect(recordsDelete).toHaveBeenCalledWith({ userId: CUSTOMER_ID });
    });

    it('keeps the record when the photo cannot be deleted, so it can be retried', async () => {
      const { service, deleteObject, recordsDelete } = buildHarness({ record: existingRecord() });
      deleteObject.mockRejectedValue(new Error('storage down'));

      await expect(service.eraseRecord(CUSTOMER_ID)).rejects.toThrow('storage down');
      expect(recordsDelete).not.toHaveBeenCalled();
    });
  });
});
