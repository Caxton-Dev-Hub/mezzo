import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { PlatformFlag } from '../database/entities/platform-flag.entity';
import { PHONE_VERIFICATION_REQUIRED_FLAG_KEY } from './platform-flag-key';
import { SettingsService } from './settings.service';

describe('SettingsService phone verification requirement', () => {
  const findOne = jest.fn();
  const save = jest.fn();
  const create = jest.fn((flag: Partial<PlatformFlag>) => flag);
  const service = new SettingsService(
    { findOne, save, create } as unknown as Repository<PlatformFlag>,
    {} as ConfigService,
  );

  beforeEach(() => {
    findOne.mockReset();
    save.mockReset();
  });

  it('is required when no admin has set it', async () => {
    findOne.mockResolvedValue(null);

    await expect(service.getPhoneVerificationSetting()).resolves.toEqual({
      phoneVerificationRequired: true,
      updatedAt: null,
      updatedById: null,
    });
  });

  it('is not required once an admin has waived it', async () => {
    findOne.mockResolvedValue({ enabled: false, updatedAt: new Date(), updatedById: 'admin-id' });

    await expect(service.isPhoneVerificationRequired()).resolves.toBe(false);
  });

  it('stores the waiver against the admin and returns the change', async () => {
    findOne.mockResolvedValue(null);

    await expect(service.setPhoneVerificationRequired('admin-id', false)).resolves.toEqual({
      before: true,
      after: false,
    });
    expect(save).toHaveBeenCalledWith({
      key: PHONE_VERIFICATION_REQUIRED_FLAG_KEY,
      enabled: false,
      updatedById: 'admin-id',
    });
  });
});
