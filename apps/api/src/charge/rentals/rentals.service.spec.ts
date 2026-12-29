/* eslint-disable @typescript-eslint/unbound-method, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unnecessary-type-assertion */
import { Logger } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { RentalsService } from './rentals.service';
import { Rental, RentalStatus } from '../database/entities/rental.entity';
import { RentalCharge, RentalChargeType } from '../database/entities/rental-charge.entity';
import { Powerbank, PowerbankStatus } from '../database/entities/powerbank.entity';
import {
  OutstandingBalance,
  OutstandingBalanceReason,
} from '../database/entities/outstanding-balance.entity';
import { LedgerService } from '../../platform/ledger/ledger.service';
// @ts-expect-error - used in type annotation
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import type { LedgerPosting } from '../../platform/database/entities/ledger-posting.entity';
import { AuditService } from '../../platform/audit/audit.service';
import { UsersService } from '../../platform/identity/users/users.service';
import { PricingService } from './pricing.service';
import { CustomersService } from '../customers/customers.service';
import { ShopsService } from '../shops/shops.service';
import { User } from '../../platform/database/entities/user.entity';
import { UserRole } from '../../platform/identity/users/entities/user-role.enum';
import { Money } from '../../platform/common/money/money';
import {
  CustomerRecordRequiredError,
  LateRentalExistsError,
  OutstandingBalanceExistsError,
  PowerbankNotAvailableError,
  CustomerNotFoundError,
  PhoneNotVerifiedError,
  InsufficientWalletBalanceError,
  CheckoutNotPermittedError,
  ShopAccessDeniedError,
  PowerbankShopMismatchError,
  RentalNotActiveError,
  RentalNotUnreturnedError,
  ReplacementAlreadyChargedError,
  ReplacementAlreadyReversedError,
} from './rentals.errors';
import {
  BASE_RATE_KOBO,
  HOURLY_OVERAGE_KOBO,
  MAX_OVERAGE_KOBO,
} from './entities/pricing.constants';

describe('RentalsService', () => {
  let service: RentalsService;
  let rentalsRepo: jest.Mocked<Repository<Rental>>;
  let outstandingBalancesRepo: jest.Mocked<Repository<OutstandingBalance>>;
  let ledgerService: jest.Mocked<LedgerService>;
  let auditService: jest.Mocked<AuditService>;
  let usersService: jest.Mocked<UsersService>;
  let customersService: jest.Mocked<CustomersService>;
  let shopsService: jest.Mocked<ShopsService>;
  let powerbanksRepo: jest.Mocked<Repository<Powerbank>>;
  let rentalChargesRepo: jest.Mocked<Repository<RentalCharge>>;

  const lateFees = {
    hourlyOverageAmount: HOURLY_OVERAGE_KOBO.toString(),
    maxOverageAmount: MAX_OVERAGE_KOBO.toString(),
  };

  const mockEntityManager = {
    findOne: jest.fn() as jest.MockedFunction<(entity: unknown, options?: unknown) => Promise<unknown>>,
    find: jest.fn() as jest.MockedFunction<(entity: unknown, options?: unknown) => Promise<unknown[]>>,
    save: jest.fn() as jest.MockedFunction<(entity: unknown, data: unknown) => Promise<unknown>>,
    create: jest.fn() as jest.MockedFunction<(entity: unknown, data?: unknown) => unknown>,
    getRepository: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RentalsService,
        {
          provide: getRepositoryToken(Rental),
          useValue: {
            find: jest.fn().mockResolvedValue([]),
            findOne: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(RentalCharge),
          useValue: {
            countBy: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Powerbank),
          useValue: {
            find: jest.fn(),
            findOne: jest.fn(),
            save: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(OutstandingBalance),
          useValue: {
            find: jest.fn(),
            findOne: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
          },
        },
        {
          provide: LedgerService,
          useValue: {
            postTransaction: jest.fn(),
            getBalanceForUpdate: jest.fn(),
          },
        },
        {
          provide: AuditService,
          useValue: {
            record: jest.fn(),
          },
        },
        {
          provide: UsersService,
          useValue: {
            findByEmail: jest.fn(),
            findByIds: jest.fn(),
            findEmailsByIds: jest.fn(),
          },
        },
        {
          provide: PricingService,
          useValue: {
            getActivePricing: jest.fn().mockResolvedValue({
              id: '00000000-0000-0000-0000-000000000000',
              baseRateAmount: BASE_RATE_KOBO.toString(),
              baseRateCurrency: 'NGN',
              hourlyOverageAmount: HOURLY_OVERAGE_KOBO.toString(),
              maxOverageAmount: MAX_OVERAGE_KOBO.toString(),
              rentalDurationMs: '86400000',
              effectiveFrom: new Date('2024-01-01T00:00:00Z'),
              createdBy: '00000000-0000-0000-0000-000000000000',
              createdAt: new Date('2024-01-01T00:00:00Z'),
            }),
            calculateBaseCharge: jest.fn().mockResolvedValue(BASE_RATE_KOBO),
            calculateOverageCharge: jest.fn().mockImplementation((hours: number) =>
              Promise.resolve(Math.min(hours * HOURLY_OVERAGE_KOBO, MAX_OVERAGE_KOBO)),
            ),
            clearCache: jest.fn(),
          },
        },
        {
          provide: CustomersService,
          useValue: {
            isPhoneVerificationWaived: jest.fn().mockResolvedValue(false),
            hasRecord: jest.fn().mockResolvedValue(true),
          },
        },
        {
          provide: ShopsService,
          useValue: {
            getStaffShopIds: jest.fn(),
          },
        },
        {
          provide: DataSource,
          useValue: {
            transaction: jest.fn().mockImplementation(async (callback: (manager: typeof mockEntityManager) => Promise<unknown>) => {
              return callback(mockEntityManager);
            }),
          },
        },
      ],
    }).compile();

    service = module.get<RentalsService>(RentalsService);
    rentalsRepo = module.get(getRepositoryToken(Rental));
    outstandingBalancesRepo = module.get(getRepositoryToken(OutstandingBalance));
    ledgerService = module.get(LedgerService);
    auditService = module.get(AuditService);
    usersService = module.get(UsersService);
    shopsService = module.get(ShopsService);
    customersService = module.get(CustomersService);
    powerbanksRepo = module.get(getRepositoryToken(Powerbank));
    rentalChargesRepo = module.get(getRepositoryToken(RentalCharge));

    jest.clearAllMocks();
  });

  describe('getRequirements', () => {
    it('reports what this user still needs before renting', async () => {
      customersService.isPhoneVerificationWaived.mockResolvedValue(true);
      customersService.hasRecord.mockResolvedValue(false);

      await expect(service.getRequirements('user-id')).resolves.toEqual({
        phoneVerificationRequired: false,
        customerRecordRequired: true,
      });
      expect(customersService.isPhoneVerificationWaived).toHaveBeenCalledWith('user-id');
      expect(customersService.hasRecord).toHaveBeenCalledWith('user-id');
    });
  });

  describe('checkout', () => {
    const userId = 'user-id';
    const customerEmail = 'customer@example.com';
    const dto = { powerbankId: 'pb-id', shopId: 'shop-id', customerEmail };
    const mockCustomer = {
      id: userId,
      email: customerEmail,
      role: UserRole.USER,
      emailVerifiedAt: new Date(),
      phoneVerifiedAt: new Date(),
    } as User;

    it('should throw CustomerNotFoundError if customer email not found', async () => {
      usersService.findByEmail.mockResolvedValue(null);

      await expect(service.checkout({ id: 'admin-id', role: UserRole.ADMIN }, dto)).rejects.toThrow(CustomerNotFoundError);
    });

    it('should throw PhoneNotVerifiedError if user phone is unverified', async () => {
      const unverifiedCustomer = {
        ...mockCustomer,
        phoneVerifiedAt: null,
      } as User;
      
      usersService.findByEmail.mockResolvedValue(unverifiedCustomer);

      await expect(service.checkout({ id: userId, role: UserRole.USER }, dto)).rejects.toThrow(PhoneNotVerifiedError);
    });

    it('skips the phone check for a waived customer but still requires a staff record', async () => {
      customersService.isPhoneVerificationWaived.mockResolvedValue(true);
      usersService.findByEmail.mockResolvedValue({ ...mockCustomer, phoneVerifiedAt: null } as User);
      customersService.hasRecord.mockResolvedValue(false);

      await expect(service.checkout({ id: userId, role: UserRole.USER }, dto)).rejects.toThrow(CustomerRecordRequiredError);
    });

    it('should throw CustomerRecordRequiredError if staff have not recorded the customer', async () => {
      usersService.findByEmail.mockResolvedValue(mockCustomer);
      customersService.hasRecord.mockResolvedValue(false);

      await expect(service.checkout({ id: userId, role: UserRole.USER }, dto)).rejects.toThrow(CustomerRecordRequiredError);
    });

    it('should throw OutstandingBalanceExistsError if user has uncleared balances', async () => {
      usersService.findByEmail.mockResolvedValue(mockCustomer);

      outstandingBalancesRepo.find.mockResolvedValue([
        {
          id: 'ob1',
          userId,
          amount: '5000',
          currency: 'NGN',
          reason: OutstandingBalanceReason.RENTAL_OVERAGE,
          clearedAt: null,
        } as OutstandingBalance,
      ]);

      await expect(service.checkout({ id: userId, role: UserRole.USER }, dto)).rejects.toThrow(OutstandingBalanceExistsError);
    });

    it('should charge BASE_RATE_KOBO from wallet and create rental', async () => {
      usersService.findByEmail.mockResolvedValue(mockCustomer);

      outstandingBalancesRepo.find.mockResolvedValue([]);

      const powerbank = {
        id: 'pb-id',
        status: PowerbankStatus.AVAILABLE,
        shopId: 'shop-id',
      } as Powerbank;

      const rental = {
        id: 'rental-id',
        powerbankId: dto.powerbankId,
        userId,
        shopId: dto.shopId,
        status: RentalStatus.ACTIVE,
        baseChargeAmount: BASE_RATE_KOBO.toString(),
        baseChargeCurrency: 'NGN',
        totalChargedAmount: BASE_RATE_KOBO.toString(),
        totalChargedCurrency: 'NGN',
        startedAt: new Date(),
        dueAt: new Date(),
      } as Rental;

      mockEntityManager.findOne.mockResolvedValue(powerbank);
      ledgerService.getBalanceForUpdate.mockResolvedValue({ amount: BASE_RATE_KOBO, currency: 'NGN' });
      mockEntityManager.save.mockResolvedValue(rental);
      mockEntityManager.create.mockReturnValue(rental);
      ledgerService.postTransaction.mockResolvedValue({ id: 'posting-id', createdAt: new Date(), idempotencyKey: 'key', correlationId: null });

      const result = await service.checkout({ id: userId, role: UserRole.USER }, dto);

      expect(result).toEqual(rental);
      expect(mockEntityManager.create).toHaveBeenCalledWith(Rental, expect.objectContaining(lateFees));
      expect(ledgerService.getBalanceForUpdate).toHaveBeenCalledWith(
        `user:${userId}:wallet:NGN`,
        'NGN',
        mockEntityManager,
      );
      expect(ledgerService.postTransaction).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            accountRef: `user:${userId}:wallet:NGN`,
            money: Money.of(BASE_RATE_KOBO, 'NGN'),
          }),
          expect.objectContaining({
            accountRef: expect.stringContaining('holding:rental:'),
          }),
        ]),
        expect.objectContaining({
          idempotencyKey: expect.stringContaining('rental-base:'),
        }),
        mockEntityManager,
      );
    });

    describe('while an earlier rental is late', () => {
      const late = [{ id: 'late-1' }, { id: 'late-2' }] as Rental[];

      beforeEach(() => {
        usersService.findByEmail.mockResolvedValue(mockCustomer);
        outstandingBalancesRepo.find.mockResolvedValue([]);
        rentalsRepo.find.mockResolvedValue(late);
      });

      it('refuses another powerbank, for the customer and for staff', async () => {
        rentalChargesRepo.countBy.mockResolvedValue(1);
        shopsService.getStaffShopIds.mockResolvedValue(['shop-id']);

        await expect(service.checkout({ id: userId, role: UserRole.USER }, dto)).rejects.toThrow(LateRentalExistsError);
        await expect(service.checkout({ id: 'staff-id', role: UserRole.STAFF }, dto)).rejects.toThrow(
          LateRentalExistsError,
        );
        expect(mockEntityManager.save).not.toHaveBeenCalled();
      });

      it('no longer counts powerbanks whose replacement was charged', async () => {
        rentalChargesRepo.countBy.mockResolvedValue(2);
        mockEntityManager.findOne.mockResolvedValue(null);

        await expect(service.checkout({ id: userId, role: UserRole.USER }, dto)).rejects.toThrow(
          PowerbankNotAvailableError,
        );
      });
    });

    it('should throw PowerbankNotAvailableError if powerbank is not AVAILABLE', async () => {
      usersService.findByEmail.mockResolvedValue(mockCustomer);

      outstandingBalancesRepo.find.mockResolvedValue([]);

      mockEntityManager.findOne.mockResolvedValue({
        id: 'pb-id',
        status: PowerbankStatus.RENTED,
      });

      await expect(service.checkout({ id: userId, role: UserRole.USER }, dto)).rejects.toThrow(PowerbankNotAvailableError);
    });
  });

  describe('runOverdueAccrual', () => {
    it('should post 2500 kobo at 1 hour overdue', async () => {
      const oneHourAgo = new Date(Date.now() - 3600000);
      const rental = {
        id: 'rental-id',
        userId: 'user-id',
        powerbankId: 'pb-id',
        status: RentalStatus.ACTIVE,
        dueAt: oneHourAgo,
        ...lateFees,
        totalChargedAmount: BASE_RATE_KOBO.toString(),
      } as Rental;

      rentalsRepo.find.mockResolvedValue([rental]);
      mockEntityManager.findOne.mockResolvedValue(rental);
      mockEntityManager.find.mockResolvedValue([]);
      mockEntityManager.save.mockResolvedValue(rental);
      mockEntityManager.create.mockImplementation((_entity: unknown, data: unknown) => data as RentalCharge);
      ledgerService.getBalanceForUpdate.mockResolvedValue({ amount: 100000, currency: 'NGN' });
      ledgerService.postTransaction.mockResolvedValue({ id: 'posting-id', createdAt: new Date(), idempotencyKey: 'key', correlationId: null });

      await service.runOverdueAccrual();

      expect(ledgerService.postTransaction).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          idempotencyKey: 'rental-overage:rental-id:1',
        }),
        mockEntityManager,
      );
    });

    it('should post 30000 kobo at 12 hours overdue', async () => {
      const twelveHoursAgo = new Date(Date.now() - 12 * 3600000);
      const rental = {
        id: 'rental-id',
        userId: 'user-id',
        powerbankId: 'pb-id',
        status: RentalStatus.OVERDUE,
        dueAt: twelveHoursAgo,
        ...lateFees,
        totalChargedAmount: BASE_RATE_KOBO.toString(),
      } as Rental;

      rentalsRepo.find.mockResolvedValue([rental]);
      mockEntityManager.findOne.mockResolvedValue(rental);
      mockEntityManager.find.mockResolvedValue([]);
      mockEntityManager.save.mockResolvedValue(rental);
      mockEntityManager.create.mockImplementation((_entity: unknown, data: unknown) => data as RentalCharge);
      ledgerService.getBalanceForUpdate.mockResolvedValue({ amount: 100000, currency: 'NGN' });
      ledgerService.postTransaction.mockResolvedValue({ id: 'posting-id', createdAt: new Date(), idempotencyKey: 'key', correlationId: null });

      await service.runOverdueAccrual();

      const expectedCharge = 12 * HOURLY_OVERAGE_KOBO;
      expect(ledgerService.postTransaction).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            money: Money.of(expectedCharge, 'NGN'),
          }),
        ]),
        expect.objectContaining({
          idempotencyKey: 'rental-overage:rental-id:12',
        }),
        mockEntityManager,
      );
    });

    it('should cap overage at 60000 kobo (24 hours)', async () => {
      const twentyFiveHoursAgo = new Date(Date.now() - 25 * 3600000);
      const rental = {
        id: 'rental-id',
        userId: 'user-id',
        powerbankId: 'pb-id',
        status: RentalStatus.OVERDUE,
        dueAt: twentyFiveHoursAgo,
        ...lateFees,
        baseChargeAmount: BASE_RATE_KOBO.toString(),
        baseChargeCurrency: 'NGN',
        totalChargedAmount: BASE_RATE_KOBO.toString(),
      } as Rental;

      rentalsRepo.find.mockResolvedValue([rental]);
      mockEntityManager.findOne.mockResolvedValue(rental);
      mockEntityManager.find.mockResolvedValue([]);
      mockEntityManager.save.mockResolvedValue(rental);
      mockEntityManager.create.mockImplementation((_entity: unknown, data: unknown) => data as RentalCharge);
      ledgerService.getBalanceForUpdate.mockResolvedValue({ amount: 100000, currency: 'NGN' });
      ledgerService.postTransaction.mockResolvedValue({ id: 'posting-id', createdAt: new Date(), idempotencyKey: 'key', correlationId: null });

      await service.runOverdueAccrual();

      expect(ledgerService.postTransaction).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            money: Money.of(MAX_OVERAGE_KOBO, 'NGN'),
          }),
        ]),
        expect.anything(),
        mockEntityManager,
      );
    });

    it('uses the late fee set at checkout, not the current price', async () => {
      const rental = {
        id: 'rental-id',
        userId: 'user-id',
        powerbankId: 'pb-id',
        status: RentalStatus.OVERDUE,
        dueAt: new Date(Date.now() - 3 * 3600000),
        hourlyOverageAmount: '1000',
        maxOverageAmount: '2500',
        totalChargedAmount: (BASE_RATE_KOBO + 2000).toString(),
      } as Rental;
      rentalsRepo.find.mockResolvedValue([rental]);
      mockEntityManager.findOne.mockResolvedValue(rental);
      mockEntityManager.find.mockResolvedValue([{ amount: '2000' } as RentalCharge]);
      mockEntityManager.create.mockImplementation((_entity: unknown, data: unknown) => data);
      ledgerService.getBalanceForUpdate.mockResolvedValue({ amount: 100000, currency: 'NGN' });

      await service.runOverdueAccrual();

      expect(mockEntityManager.save).toHaveBeenCalledWith(
        RentalCharge,
        expect.objectContaining({ chargeType: RentalChargeType.OVERAGE, amount: '500' }),
      );
    });

    it('carries on to the next rental when one fails', async () => {
      const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      const [broken, healthy] = ['broken', 'healthy'].map(
        (id) =>
          ({
            id,
            userId: 'user-id',
            powerbankId: 'pb-id',
            status: RentalStatus.OVERDUE,
            dueAt: new Date(Date.now() - 3600000),
            ...lateFees,
            totalChargedAmount: BASE_RATE_KOBO.toString(),
          }) as Rental,
      );
      rentalsRepo.find.mockResolvedValue([broken, healthy]);
      mockEntityManager.findOne.mockRejectedValueOnce(new Error('boom')).mockResolvedValue(healthy);
      mockEntityManager.find.mockResolvedValue([]);
      mockEntityManager.create.mockImplementation((_entity: unknown, data: unknown) => data);
      ledgerService.getBalanceForUpdate.mockResolvedValue({ amount: 100000, currency: 'NGN' });

      await service.runOverdueAccrual();

      expect(ledgerService.postTransaction).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ idempotencyKey: 'rental-overage:healthy:1' }),
        mockEntityManager,
      );
      expect(error).toHaveBeenCalledWith(expect.stringContaining('broken'));
      error.mockRestore();
    });

    it('charges nothing for a rental checked in after the run started', async () => {
      const dueAt = new Date(Date.now() - 3600000);
      rentalsRepo.find.mockResolvedValue([{ id: 'rental-id', status: RentalStatus.OVERDUE, dueAt } as Rental]);
      mockEntityManager.findOne.mockResolvedValue({
        id: 'rental-id',
        status: RentalStatus.RETURNED,
        dueAt,
        ...lateFees,
      });

      await service.runOverdueAccrual();

      expect(mockEntityManager.save).not.toHaveBeenCalled();
      expect(ledgerService.postTransaction).not.toHaveBeenCalled();
    });

    it('should be idempotent and not post duplicate charge on re-run', async () => {
      const oneHourAgo = new Date(Date.now() - 3600000);
      const rental = {
        id: 'rental-id',
        userId: 'user-id',
        powerbankId: 'pb-id',
        status: RentalStatus.OVERDUE,
        dueAt: oneHourAgo,
        ...lateFees,
        totalChargedAmount: (BASE_RATE_KOBO + HOURLY_OVERAGE_KOBO).toString(),
      } as Rental;

      rentalsRepo.find.mockResolvedValue([rental]);
      mockEntityManager.findOne.mockResolvedValue(rental);
      mockEntityManager.find.mockResolvedValue([
        {
          rentalId: rental.id,
          chargeType: RentalChargeType.OVERAGE,
          amount: HOURLY_OVERAGE_KOBO.toString(),
        } as RentalCharge,
      ]);

      await service.runOverdueAccrual();

      expect(ledgerService.postTransaction).not.toHaveBeenCalled();
    });

    it('should transition to UNRETURNED at 24 overage hours', async () => {
      const twentyFourHoursAgo = new Date(Date.now() - 24 * 3600000);
      const rental = {
        id: 'rental-id',
        userId: 'user-id',
        powerbankId: 'pb-id',
        status: RentalStatus.OVERDUE,
        dueAt: twentyFourHoursAgo,
        ...lateFees,
        baseChargeAmount: BASE_RATE_KOBO.toString(),
        baseChargeCurrency: 'NGN',
        totalChargedAmount: BASE_RATE_KOBO.toString(),
      } as Rental;

      const powerbank = {
        id: 'pb-id',
        status: PowerbankStatus.OVERDUE,
      } as Powerbank;

      rentalsRepo.find.mockResolvedValue([rental]);
      mockEntityManager.findOne
        .mockResolvedValueOnce(rental)
        .mockResolvedValueOnce(powerbank);
      mockEntityManager.find.mockResolvedValue([]);
      mockEntityManager.save.mockResolvedValue(rental);
      mockEntityManager.create.mockImplementation((_entity: unknown, data: unknown) => data as RentalCharge);
      ledgerService.getBalanceForUpdate.mockResolvedValue({ amount: 100000, currency: 'NGN' });
      ledgerService.postTransaction.mockResolvedValue({ id: 'posting-id', createdAt: new Date(), idempotencyKey: 'key', correlationId: null });

      await service.runOverdueAccrual();

      expect(mockEntityManager.save).toHaveBeenCalledWith(
        Rental,
        expect.objectContaining({
          status: RentalStatus.UNRETURNED,
        }),
      );
      expect(mockEntityManager.save).toHaveBeenCalledWith(
        Powerbank,
        expect.objectContaining({
          status: PowerbankStatus.UNRETURNED,
        }),
      );
      expect(ledgerService.postTransaction).toHaveBeenCalledWith(
        [
          expect.objectContaining({ accountRef: 'holding:rental:rental-id:NGN', direction: 'DEBIT' }),
          expect.objectContaining({ accountRef: 'platform:rental_revenue:NGN', direction: 'CREDIT' }),
        ],
        expect.objectContaining({ idempotencyKey: 'rental-base-recognize:rental-id' }),
        mockEntityManager,
      );
    });

    it('should create OutstandingBalance when wallet insufficient', async () => {
      const oneHourAgo = new Date(Date.now() - 3600000);
      const rental = {
        id: 'rental-id',
        userId: 'user-id',
        powerbankId: 'pb-id',
        status: RentalStatus.OVERDUE,
        dueAt: oneHourAgo,
        ...lateFees,
        totalChargedAmount: BASE_RATE_KOBO.toString(),
      } as Rental;

      rentalsRepo.find.mockResolvedValue([rental]);
      mockEntityManager.findOne.mockResolvedValue(rental);
      mockEntityManager.find.mockResolvedValue([]);
      mockEntityManager.save.mockResolvedValue(rental);
      mockEntityManager.create.mockImplementation((_entity: unknown, data: unknown) => data as RentalCharge);
      ledgerService.getBalanceForUpdate.mockResolvedValue({ amount: 0, currency: 'NGN' });

      await service.runOverdueAccrual();

      expect(mockEntityManager.save).toHaveBeenCalledWith(
        OutstandingBalance,
        expect.objectContaining({
          userId: 'user-id',
          amount: HOURLY_OVERAGE_KOBO.toString(),
          reason: OutstandingBalanceReason.RENTAL_OVERAGE,
        }),
      );
      expect(ledgerService.postTransaction).not.toHaveBeenCalled();
    });

    it('should block checkout when outstanding balance exists', async () => {
      const userId = 'user-id';
      const customerEmail = 'customer@example.com';
      const dto = { powerbankId: 'pb-id', shopId: 'shop-id', customerEmail };
      const mockCustomer = {
        id: userId,
        email: customerEmail,
        role: UserRole.USER,
        emailVerifiedAt: new Date(),
        phoneVerifiedAt: new Date(),
      } as User;

      usersService.findByEmail.mockResolvedValue(mockCustomer);

      outstandingBalancesRepo.find.mockResolvedValue([
        {
          id: 'ob1',
          userId,
          amount: '2500',
          currency: 'NGN',
          reason: OutstandingBalanceReason.RENTAL_OVERAGE,
          clearedAt: null,
        } as OutstandingBalance,
      ]);

      await expect(service.checkout({ id: userId, role: UserRole.USER }, dto)).rejects.toThrow(OutstandingBalanceExistsError);
    });
  });

  describe('closeForMissingPowerbank', () => {
    it('closes the open rental, recognises its base charge and records who did it', async () => {
      const rental = {
        id: 'rental-id',
        status: RentalStatus.ACTIVE,
        baseChargeAmount: BASE_RATE_KOBO.toString(),
        baseChargeCurrency: 'NGN',
      } as Rental;
      mockEntityManager.find.mockResolvedValue([rental]);

      await service.closeForMissingPowerbank('pb-id', 'staff-id', mockEntityManager as unknown as EntityManager);

      expect(mockEntityManager.save).toHaveBeenCalledWith(
        Rental,
        expect.objectContaining({ id: 'rental-id', status: RentalStatus.UNRETURNED }),
      );
      expect(ledgerService.postTransaction).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ idempotencyKey: 'rental-base-recognize:rental-id' }),
        mockEntityManager,
      );
      expect(auditService.record).toHaveBeenCalledWith(
        expect.objectContaining({ actorId: 'staff-id', action: 'rental.mark_unreturned' }),
        mockEntityManager,
      );
    });
  });

  describe('chargeReplacement', () => {
    const rental = {
      id: 'rental-id',
      userId: 'user-id',
      powerbankId: 'pb-id',
      status: RentalStatus.UNRETURNED,
    } as Rental;
    const powerbank = {
      id: 'pb-id',
      replacementPriceAmount: '50000',
      replacementPriceCurrency: 'NGN',
    } as Powerbank;

    const chargeWithWallet = async (walletKobo: number) => {
      mockEntityManager.findOne
        .mockResolvedValueOnce(rental)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(powerbank);
      mockEntityManager.save.mockResolvedValue({});
      mockEntityManager.create.mockImplementation((_entity: unknown, data: unknown) => data as RentalCharge);
      ledgerService.getBalanceForUpdate.mockResolvedValue({ amount: walletKobo, currency: 'NGN' });
      ledgerService.postTransaction.mockResolvedValue({ id: 'posting-1', createdAt: new Date(), idempotencyKey: 'key', correlationId: null });
      auditService.record.mockResolvedValue({} as never);
      await service.chargeReplacement('rental-id', 'admin-id', 'Lost powerbank');
    };

    it('debits the full price when the wallet covers it', async () => {
      await chargeWithWallet(80000);

      expect(ledgerService.postTransaction).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ accountRef: 'user:user-id:wallet:NGN', money: Money.of(50000, 'NGN') }),
        ]),
        expect.objectContaining({ idempotencyKey: 'rental-replacement:rental-id' }),
        mockEntityManager,
      );
      expect(mockEntityManager.save).not.toHaveBeenCalledWith(OutstandingBalance, expect.anything());
      expect(mockEntityManager.save).toHaveBeenCalledWith(
        RentalCharge,
        expect.objectContaining({ amount: '50000', ledgerPostingId: 'posting-1' }),
      );
    });

    it('debits what the wallet holds and records only the deficit as outstanding', async () => {
      await chargeWithWallet(10000);

      expect(ledgerService.postTransaction).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ accountRef: 'user:user-id:wallet:NGN', money: Money.of(10000, 'NGN') }),
        ]),
        expect.objectContaining({ idempotencyKey: 'rental-replacement:rental-id' }),
        mockEntityManager,
      );
      expect(mockEntityManager.save).toHaveBeenCalledWith(
        OutstandingBalance,
        expect.objectContaining({
          userId: 'user-id',
          amount: '40000',
          currency: 'NGN',
          reason: OutstandingBalanceReason.REPLACEMENT_CHARGE,
        }),
      );
      expect(mockEntityManager.save).toHaveBeenCalledWith(
        RentalCharge,
        expect.objectContaining({ amount: '50000', ledgerPostingId: 'posting-1' }),
      );
    });

    it('records the whole price as outstanding when the wallet is empty', async () => {
      await chargeWithWallet(0);

      expect(ledgerService.postTransaction).not.toHaveBeenCalled();
      expect(mockEntityManager.save).toHaveBeenCalledWith(
        OutstandingBalance,
        expect.objectContaining({ amount: '50000' }),
      );
      expect(mockEntityManager.save).toHaveBeenCalledWith(
        RentalCharge,
        expect.objectContaining({ ledgerPostingId: null }),
      );
    });
  });

  describe('reverseReplacement', () => {
    const rental = { id: 'rental-id', userId: 'user-id', powerbankId: 'pb-id' } as Rental;
    const charge = (ledgerPostingId: string | null, reversedAt: Date | null = null) =>
      ({
        id: 'charge-id',
        rentalId: 'rental-id',
        chargeType: RentalChargeType.REPLACEMENT,
        amount: '50000',
        currency: 'NGN',
        ledgerPostingId,
        reversedAt,
      }) as RentalCharge;
    const debt = (amount: string, clearedAt: Date | null) =>
      ({
        id: 'ob-id',
        userId: 'user-id',
        rentalId: 'rental-id',
        amount,
        reason: OutstandingBalanceReason.REPLACEMENT_CHARGE,
        clearedAt,
      }) as OutstandingBalance;

    const reverse = async (replacementCharge: RentalCharge, outstanding: OutstandingBalance | null) => {
      mockEntityManager.findOne
        .mockResolvedValueOnce(rental)
        .mockResolvedValueOnce(replacementCharge)
        .mockResolvedValueOnce(outstanding);
      mockEntityManager.save.mockResolvedValue({});
      ledgerService.postTransaction.mockResolvedValue({ id: 'posting-id', createdAt: new Date(), idempotencyKey: 'key', correlationId: null });
      auditService.record.mockResolvedValue({} as never);
      await service.reverseReplacement('rental-id', 'admin-id', 'Powerbank returned');
    };

    const expectRefund = (kobo: number) =>
      expect(ledgerService.postTransaction).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ accountRef: 'user:user-id:wallet:NGN', money: Money.of(kobo, 'NGN') }),
        ]),
        expect.objectContaining({ idempotencyKey: 'rental-replacement-reversal:rental-id' }),
        mockEntityManager,
      );

    it('refunds the full price when the wallet paid it all', async () => {
      await reverse(charge('posting-1'), null);

      expectRefund(50000);
      expect(mockEntityManager.save).toHaveBeenCalledWith(
        RentalCharge,
        expect.objectContaining({ reversedAt: expect.any(Date) }),
      );
    });

    it('refunds only the upfront part and forgives the unpaid deficit', async () => {
      const outstanding = debt('40000', null);
      await reverse(charge('posting-1'), outstanding);

      expectRefund(10000);
      expect(mockEntityManager.save).toHaveBeenCalledWith(
        OutstandingBalance,
        expect.objectContaining({ id: 'ob-id', clearedAt: expect.any(Date) }),
      );
    });

    it('also refunds a deficit that was later collected from a top-up', async () => {
      await reverse(charge('posting-1'), debt('40000', new Date('2026-01-01')));

      expectRefund(50000);
      expect(mockEntityManager.save).not.toHaveBeenCalledWith(OutstandingBalance, expect.anything());
    });

    it('refunds a fully deferred charge once it has been collected', async () => {
      await reverse(charge(null), debt('50000', new Date('2026-01-01')));

      expectRefund(50000);
    });

    it('refuses to reverse the same replacement twice', async () => {
      mockEntityManager.findOne
        .mockResolvedValueOnce(rental)
        .mockResolvedValueOnce(charge('posting-1', new Date()));

      await expect(service.reverseReplacement('rental-id', 'admin-id')).rejects.toThrow(
        ReplacementAlreadyReversedError,
      );
      expect(ledgerService.postTransaction).not.toHaveBeenCalled();
    });
  });

  describe('checkout safeguards', () => {
    const customer = {
      id: 'customer-id',
      email: 'customer@example.com',
      role: UserRole.USER,
      emailVerifiedAt: new Date(),
      phoneVerifiedAt: new Date(),
    } as User;
    const dto = { powerbankId: 'pb-id', shopId: 'shop-id', customerEmail: customer.email };

    const readyCustomer = () => {
      usersService.findByEmail.mockResolvedValue(customer);
      outstandingBalancesRepo.find.mockResolvedValue([]);
    };

    it('rejects a customer starting a rental for someone else', async () => {
      readyCustomer();

      await expect(service.checkout({ id: 'other-user', role: UserRole.USER }, dto)).rejects.toThrow(
        CheckoutNotPermittedError,
      );
      expect(ledgerService.postTransaction).not.toHaveBeenCalled();
    });

    it('rejects staff checking out at a shop they are not assigned to', async () => {
      readyCustomer();
      shopsService.getStaffShopIds.mockResolvedValue(['another-shop']);

      await expect(service.checkout({ id: 'staff-id', role: UserRole.STAFF }, dto)).rejects.toThrow(
        ShopAccessDeniedError,
      );
    });

    it('rejects a powerbank that belongs to a different shop', async () => {
      readyCustomer();
      mockEntityManager.findOne.mockResolvedValue({
        id: 'pb-id',
        status: PowerbankStatus.AVAILABLE,
        shopId: 'elsewhere',
      });

      await expect(service.checkout({ id: customer.id, role: UserRole.USER }, dto)).rejects.toThrow(
        PowerbankShopMismatchError,
      );
    });

    it('rejects checkout when the wallet cannot cover the base charge', async () => {
      readyCustomer();
      mockEntityManager.findOne.mockResolvedValue({
        id: 'pb-id',
        status: PowerbankStatus.AVAILABLE,
        shopId: 'shop-id',
      });
      ledgerService.getBalanceForUpdate.mockResolvedValue({ amount: BASE_RATE_KOBO - 1, currency: 'NGN' });

      await expect(service.checkout({ id: customer.id, role: UserRole.USER }, dto)).rejects.toThrow(
        InsufficientWalletBalanceError,
      );
      expect(ledgerService.postTransaction).not.toHaveBeenCalled();
      expect(mockEntityManager.save).not.toHaveBeenCalled();
    });
  });

  describe('checkin', () => {
    const activeRental = () =>
      ({
        id: 'rental-id',
        userId: 'customer-id',
        shopId: 'shop-id',
        powerbankId: 'pb-id',
        status: RentalStatus.ACTIVE,
        baseChargeAmount: BASE_RATE_KOBO.toString(),
        baseChargeCurrency: 'NGN',
      }) as Rental;

    it('returns the powerbank and recognises the held base charge as revenue', async () => {
      mockEntityManager.findOne
        .mockResolvedValueOnce(activeRental())
        .mockResolvedValueOnce({ id: 'pb-id', status: PowerbankStatus.RENTED });
      mockEntityManager.save.mockResolvedValue({});
      ledgerService.postTransaction.mockResolvedValue({ id: 'posting-id', createdAt: new Date(), idempotencyKey: 'key', correlationId: null });

      const result = await service.checkin('rental-id', { id: 'admin-id', role: UserRole.ADMIN });

      expect(result.status).toBe(RentalStatus.RETURNED);
      expect(mockEntityManager.save).toHaveBeenCalledWith(
        Powerbank,
        expect.objectContaining({ id: 'pb-id', status: PowerbankStatus.CHARGING }),
      );
      expect(ledgerService.postTransaction).toHaveBeenCalledWith(
        [
          expect.objectContaining({ accountRef: 'holding:rental:rental-id:NGN', direction: 'DEBIT' }),
          expect.objectContaining({ accountRef: 'platform:rental_revenue:NGN', direction: 'CREDIT' }),
        ],
        expect.objectContaining({ idempotencyKey: 'rental-base-recognize:rental-id' }),
        mockEntityManager,
      );
    });

    it.each([
      [PowerbankStatus.UNRETURNED, true],
      [PowerbankStatus.LOST, true],
      [PowerbankStatus.AVAILABLE, false],
      [PowerbankStatus.RENTED, false],
    ])('checks in an unreturned rental whose unit is %s, putting it on charge: %s', async (status, charged) => {
      mockEntityManager.findOne
        .mockResolvedValueOnce({ ...activeRental(), status: RentalStatus.UNRETURNED })
        .mockResolvedValueOnce({ id: 'pb-id', status });
      mockEntityManager.save.mockResolvedValue({});

      const result = await service.checkin('rental-id', { id: 'admin-id', role: UserRole.ADMIN });

      expect(result.status).toBe(RentalStatus.RETURNED);
      expect(result.returnedAt).toBeInstanceOf(Date);
      const powerbankSaves = mockEntityManager.save.mock.calls.filter(([entity]) => entity === Powerbank);
      expect(powerbankSaves.map(([, saved]) => (saved as Powerbank).status)).toEqual(
        charged ? [PowerbankStatus.CHARGING] : [],
      );
    });

    it('refuses to check in a rental that is already returned', async () => {
      mockEntityManager.findOne.mockResolvedValueOnce({ ...activeRental(), status: RentalStatus.RETURNED });

      await expect(service.checkin('rental-id', { id: 'admin-id', role: UserRole.ADMIN })).rejects.toThrow(
        RentalNotActiveError,
      );
      expect(mockEntityManager.save).not.toHaveBeenCalled();
    });

    it('refuses staff from another shop', async () => {
      mockEntityManager.findOne.mockResolvedValueOnce(activeRental());
      shopsService.getStaffShopIds.mockResolvedValue(['another-shop']);

      await expect(service.checkin('rental-id', { id: 'staff-id', role: UserRole.STAFF })).rejects.toThrow(
        ShopAccessDeniedError,
      );
    });
  });

  describe('listUnreturned', () => {
    const unreturned = (id: string, userId: string, powerbankId: string): Rental =>
      ({
        id,
        userId,
        powerbankId,
        shopId: 'shop-1',
        status: RentalStatus.UNRETURNED,
        startedAt: new Date('2026-12-01T10:00:00Z'),
        dueAt: new Date('2026-12-02T10:00:00Z'),
      }) as Rental;

    it('names the customer and whoever referred them for each unreturned rental', async () => {
      rentalsRepo.find.mockResolvedValue([
        unreturned('rental-1', 'customer-1', 'pb-1'),
        unreturned('rental-2', 'customer-2', 'pb-2'),
      ]);
      powerbanksRepo.find.mockResolvedValue([
        { id: 'pb-1', number: '7' },
        { id: 'pb-2', number: '12' },
      ] as Powerbank[]);
      usersService.findByIds.mockResolvedValue([
        { id: 'customer-1', email: 'c1@example.com', referredById: 'referrer-1' },
        { id: 'customer-2', email: 'c2@example.com', referredById: null },
      ] as User[]);
      usersService.findEmailsByIds.mockResolvedValue(new Map([['referrer-1', 'ref@example.com']]));

      const result = await service.listUnreturned();

      expect(rentalsRepo.find).toHaveBeenCalledWith({
        where: { status: RentalStatus.UNRETURNED },
        order: { dueAt: 'ASC' },
      });
      expect(usersService.findEmailsByIds).toHaveBeenCalledWith(['referrer-1']);
      expect(result).toEqual([
        {
          rentalId: 'rental-1',
          powerbankId: 'pb-1',
          powerbankNumber: '7',
          shopId: 'shop-1',
          startedAt: '2026-12-01T10:00:00.000Z',
          dueAt: '2026-12-02T10:00:00.000Z',
          customer: { id: 'customer-1', email: 'c1@example.com' },
          referredBy: { id: 'referrer-1', email: 'ref@example.com' },
        },
        {
          rentalId: 'rental-2',
          powerbankId: 'pb-2',
          powerbankNumber: '12',
          shopId: 'shop-1',
          startedAt: '2026-12-01T10:00:00.000Z',
          dueAt: '2026-12-02T10:00:00.000Z',
          customer: { id: 'customer-2', email: 'c2@example.com' },
          referredBy: null,
        },
      ]);
    });

    it('skips the lookups when nothing is unreturned', async () => {
      rentalsRepo.find.mockResolvedValue([]);

      await expect(service.listUnreturned()).resolves.toEqual([]);
      expect(usersService.findByIds).not.toHaveBeenCalled();
    });
  });

  describe('listRentals', () => {
    it('scopes staff to the shops they are assigned to', async () => {
      shopsService.getStaffShopIds.mockResolvedValue(['shop-a']);
      rentalsRepo.find.mockResolvedValue([]);

      await service.listRentals({ id: 'staff-id', role: UserRole.STAFF });

      expect(rentalsRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { shopId: expect.objectContaining({ _value: ['shop-a'] }) } }),
      );
    });

    it('returns nothing for staff without assignments', async () => {
      shopsService.getStaffShopIds.mockResolvedValue([]);

      await expect(service.listRentals({ id: 'staff-id', role: UserRole.STAFF })).resolves.toEqual([]);
      expect(rentalsRepo.find).not.toHaveBeenCalled();
    });
  });

  describe('replacement safeguards', () => {
    it('refuses to charge a replacement unless the rental is unreturned', async () => {
      mockEntityManager.findOne.mockResolvedValueOnce({ id: 'rental-id', status: RentalStatus.ACTIVE });

      await expect(service.chargeReplacement('rental-id', 'admin-id')).rejects.toThrow(RentalNotUnreturnedError);
    });

    it('refuses to charge the same replacement twice', async () => {
      mockEntityManager.findOne
        .mockResolvedValueOnce({ id: 'rental-id', status: RentalStatus.UNRETURNED })
        .mockResolvedValueOnce({ id: 'charge-id', chargeType: RentalChargeType.REPLACEMENT });

      await expect(service.chargeReplacement('rental-id', 'admin-id')).rejects.toThrow(
        ReplacementAlreadyChargedError,
      );
      expect(mockEntityManager.save).not.toHaveBeenCalled();
    });

    it('only clears the debt when reversing a replacement the wallet never paid', async () => {
      mockEntityManager.findOne
        .mockResolvedValueOnce({ id: 'rental-id', userId: 'user-id' })
        .mockResolvedValueOnce({
          id: 'charge-id',
          chargeType: RentalChargeType.REPLACEMENT,
          amount: '50000',
          currency: 'NGN',
          ledgerPostingId: null,
          reversedAt: null,
        })
        .mockResolvedValueOnce({ id: 'ob-id', amount: '50000', clearedAt: null });
      mockEntityManager.save.mockResolvedValue({});

      await service.reverseReplacement('rental-id', 'admin-id', 'Found it');

      expect(ledgerService.postTransaction).not.toHaveBeenCalled();
      expect(mockEntityManager.save).toHaveBeenCalledWith(
        OutstandingBalance,
        expect.objectContaining({ clearedAt: expect.any(Date) }),
      );
    });
  });
});
