import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, IsNull, LessThan, Repository } from 'typeorm';
import { RentalRequirements, UnreturnedRental } from '@mezzo/shared-types';
import { Rental, RentalStatus } from '../database/entities/rental.entity';
import { RentalCharge, RentalChargeType } from '../database/entities/rental-charge.entity';
import { Powerbank, PowerbankStatus } from '../database/entities/powerbank.entity';
import {
  OutstandingBalance,
  OutstandingBalanceReason,
} from '../database/entities/outstanding-balance.entity';
import { LedgerService } from '../../platform/ledger/ledger.service';
import { AuditService } from '../../platform/audit/audit.service';
import { UsersService } from '../../platform/identity/users/users.service';
import { PricingService } from './pricing.service';
import { Money } from '../../platform/common/money/money';
import { EntryDirection } from '../../platform/ledger/entities/entry-direction.enum';
import { userWalletRef, rentalHoldingRef, rentalRevenueRef } from '../../platform/ledger/account-refs';
import { UserRole } from '../../platform/identity/users/entities/user-role.enum';
import {
  RentalNotFoundError,
  PowerbankNotAvailableError,
  CustomerRecordRequiredError,
  LateRentalExistsError,
  OutstandingBalanceExistsError,
  ReplacementChargeNotFoundError,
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
import { CheckoutDto } from './dto/rentals.schemas';
import { CustomersService } from '../customers/customers.service';
import { ShopsService } from '../shops/shops.service';
import { AuthenticatedUser } from '../../platform/common/types/authenticated-user';

const OPEN_STATUSES: readonly RentalStatus[] = [RentalStatus.ACTIVE, RentalStatus.OVERDUE];
const LATE_STATUSES: readonly RentalStatus[] = [RentalStatus.OVERDUE, RentalStatus.UNRETURNED];
const RETURNABLE_STATUSES: readonly RentalStatus[] = [...OPEN_STATUSES, RentalStatus.UNRETURNED];
const MISSING_POWERBANK_STATUSES: readonly PowerbankStatus[] = [
  PowerbankStatus.UNRETURNED,
  PowerbankStatus.LOST,
];

@Injectable()
export class RentalsService {
  private readonly logger = new Logger(RentalsService.name);

  constructor(
    @InjectRepository(Rental)
    private readonly rentals: Repository<Rental>,
    @InjectRepository(RentalCharge)
    private readonly rentalCharges: Repository<RentalCharge>,
    @InjectRepository(Powerbank)
    private readonly powerbanks: Repository<Powerbank>,
    @InjectRepository(OutstandingBalance)
    private readonly outstandingBalances: Repository<OutstandingBalance>,
    private readonly ledgerService: LedgerService,
    private readonly auditService: AuditService,
    private readonly usersService: UsersService,
    private readonly pricingService: PricingService,
    private readonly shopsService: ShopsService,
    private readonly customersService: CustomersService,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  async getRequirements(userId: string): Promise<RentalRequirements> {
    const [waived, recorded] = await Promise.all([
      this.customersService.isPhoneVerificationWaived(userId),
      this.customersService.hasRecord(userId),
    ]);
    return { phoneVerificationRequired: !waived, customerRecordRequired: !recorded };
  }

  async checkout(actor: AuthenticatedUser, dto: CheckoutDto): Promise<Rental> {
    const customer = await this.usersService.findByEmail(dto.customerEmail);

    if (actor.role === UserRole.USER && customer?.id !== actor.id) {
      throw new CheckoutNotPermittedError();
    }

    if (!customer) {
      throw new CustomerNotFoundError(dto.customerEmail);
    }

    await this.assertShopAccess(actor, dto.shopId);

    const customerId = customer.id;

    if (
      !customer.phoneVerifiedAt &&
      !(await this.customersService.isPhoneVerificationWaived(customerId))
    ) {
      throw new PhoneNotVerifiedError();
    }

    if (!(await this.customersService.hasRecord(customerId))) {
      throw new CustomerRecordRequiredError();
    }

    if (await this.hasLateRental(customerId)) {
      throw new LateRentalExistsError();
    }

    const unclearedBalances = await this.outstandingBalances.find({
      where: {
        userId: customerId,
        clearedAt: IsNull(),
      },
    });

    if (unclearedBalances.length > 0) {
      throw new OutstandingBalanceExistsError();
    }

    const baseRateKobo = await this.pricingService.calculateBaseCharge();
    const pricing = await this.pricingService.getActivePricing();
    const rentalDurationMs = Number(pricing.rentalDurationMs);

    return this.dataSource.transaction(async (manager) => {
      const powerbank = await manager.findOne(Powerbank, {
        where: { id: dto.powerbankId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!powerbank || powerbank.status !== PowerbankStatus.AVAILABLE) {
        throw new PowerbankNotAvailableError(dto.powerbankId);
      }

      if (powerbank.shopId !== dto.shopId) {
        throw new PowerbankShopMismatchError(dto.powerbankId);
      }

      const walletBalance = await this.ledgerService.getBalanceForUpdate(
        userWalletRef(customerId, 'NGN'),
        'NGN',
        manager,
      );
      if (walletBalance.amount < baseRateKobo) {
        throw new InsufficientWalletBalanceError();
      }

      const now = new Date();
      const dueAt = new Date(now.getTime() + rentalDurationMs);

      const rental = await manager.save(
        Rental,
        manager.create(Rental, {
          powerbankId: dto.powerbankId,
          userId: customerId,
          shopId: dto.shopId,
          startedAt: now,
          dueAt,
          returnedAt: null,
          status: RentalStatus.ACTIVE,
          baseChargeAmount: baseRateKobo.toString(),
          baseChargeCurrency: 'NGN',
          hourlyOverageAmount: pricing.hourlyOverageAmount,
          maxOverageAmount: pricing.maxOverageAmount,
          totalChargedAmount: baseRateKobo.toString(),
          totalChargedCurrency: 'NGN',
        }),
      );

      powerbank.status = PowerbankStatus.RENTED;
      await manager.save(Powerbank, powerbank);

      const baseMoney = Money.of(baseRateKobo, 'NGN');
      const posting = await this.ledgerService.postTransaction(
        [
          {
            accountRef: userWalletRef(customerId, 'NGN'),
            direction: EntryDirection.DEBIT,
            money: baseMoney,
          },
          {
            accountRef: rentalHoldingRef(rental.id),
            direction: EntryDirection.CREDIT,
            money: baseMoney,
          },
        ],
        {
          idempotencyKey: `rental-base:${rental.id}`,
          correlationId: rental.id,
        },
        manager,
      );

      await manager.save(
        RentalCharge,
        manager.create(RentalCharge, {
          rentalId: rental.id,
          chargeType: RentalChargeType.BASE,
          amount: baseRateKobo.toString(),
          currency: 'NGN',
          chargedAt: now,
          ledgerPostingId: posting.id,
          reason: null,
        }),
      );

      return rental;
    });
  }

  async checkin(rentalId: string, actor: AuthenticatedUser): Promise<Rental> {
    return this.dataSource.transaction(async (manager) => {
      const rental = await manager.findOne(Rental, {
        where: { id: rentalId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!rental) {
        throw new RentalNotFoundError(rentalId);
      }

      await this.assertShopAccess(actor, rental.shopId);

      if (!RETURNABLE_STATUSES.includes(rental.status)) {
        throw new RentalNotActiveError(rentalId);
      }

      const previousStatus = rental.status;

      const powerbank = await manager.findOne(Powerbank, {
        where: { id: rental.powerbankId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!powerbank) {
        throw new PowerbankNotAvailableError(rental.powerbankId);
      }

      rental.status = RentalStatus.RETURNED;
      rental.returnedAt = new Date();
      await manager.save(Rental, rental);

      if (
        OPEN_STATUSES.includes(previousStatus) ||
        MISSING_POWERBANK_STATUSES.includes(powerbank.status)
      ) {
        powerbank.status = PowerbankStatus.CHARGING;
        await manager.save(Powerbank, powerbank);
      }

      await this.recognizeBaseCharge(rental, manager);

      await this.auditService.record(
        {
          actorId: actor.id,
          action: 'rental.checkin',
          entityType: 'Rental',
          entityId: rental.id,
          before: { status: previousStatus },
          after: { status: RentalStatus.RETURNED, returnedAt: rental.returnedAt },
        },
        manager,
      );

      return rental;
    });
  }

  async listRentals(actor: AuthenticatedUser): Promise<Rental[]> {
    if (actor.role === UserRole.ADMIN) {
      return this.rentals.find({ order: { startedAt: 'DESC' } });
    }

    if (actor.role === UserRole.STAFF) {
      const shopIds = await this.shopsService.getStaffShopIds(actor.id);
      if (shopIds.length === 0) {
        return [];
      }
      return this.rentals.find({
        where: { shopId: In(shopIds) },
        order: { startedAt: 'DESC' },
      });
    }

    return this.rentals.find({
      where: { userId: actor.id },
      order: { startedAt: 'DESC' },
    });
  }

  async getRental(id: string, actor: AuthenticatedUser): Promise<Rental> {
    const rental = await this.rentals.findOne({ where: { id } });

    if (!rental) {
      throw new RentalNotFoundError(id);
    }

    if (actor.role === UserRole.ADMIN) {
      return rental;
    }

    if (actor.role === UserRole.STAFF) {
      const shopIds = await this.shopsService.getStaffShopIds(actor.id);
      if (!shopIds.includes(rental.shopId)) {
        throw new RentalNotFoundError(id);
      }
      return rental;
    }

    if (rental.userId !== actor.id) {
      throw new RentalNotFoundError(id);
    }

    return rental;
  }

  async listUnreturned(): Promise<UnreturnedRental[]> {
    const rentals = await this.rentals.find({
      where: { status: RentalStatus.UNRETURNED },
      order: { dueAt: 'ASC' },
    });

    if (rentals.length === 0) {
      return [];
    }

    const [powerbanks, customers] = await Promise.all([
      this.powerbanks.find({ where: { id: In(rentals.map((rental) => rental.powerbankId)) } }),
      this.usersService.findByIds([...new Set(rentals.map((rental) => rental.userId))]),
    ]);
    const referrerIds = customers
      .map((customer) => customer.referredById)
      .filter((id): id is string => id !== null);
    const referrerEmails = await this.usersService.findEmailsByIds([...new Set(referrerIds)]);

    const powerbankNumbers = new Map(powerbanks.map((powerbank) => [powerbank.id, powerbank.number]));
    const customersById = new Map(customers.map((customer) => [customer.id, customer]));

    return rentals.map((rental) => {
      const customer = customersById.get(rental.userId);
      const referrerId = customer?.referredById ?? null;
      const referrerEmail = referrerId ? referrerEmails.get(referrerId) : undefined;

      return {
        rentalId: rental.id,
        powerbankId: rental.powerbankId,
        powerbankNumber: powerbankNumbers.get(rental.powerbankId) ?? null,
        shopId: rental.shopId,
        startedAt: rental.startedAt.toISOString(),
        dueAt: rental.dueAt.toISOString(),
        customer: customer ? { id: customer.id, email: customer.email } : null,
        referredBy: referrerId && referrerEmail ? { id: referrerId, email: referrerEmail } : null,
      };
    });
  }

  async markUnreturned(rentalId: string, actor: AuthenticatedUser, reason?: string): Promise<Rental> {
    return this.dataSource.transaction(async (manager) => {
      const rental = await manager.findOne(Rental, {
        where: { id: rentalId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!rental) {
        throw new RentalNotFoundError(rentalId);
      }

      await this.assertShopAccess(actor, rental.shopId);

      if (!OPEN_STATUSES.includes(rental.status)) {
        throw new RentalNotActiveError(rentalId);
      }

      const powerbank = await manager.findOne(Powerbank, {
        where: { id: rental.powerbankId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!powerbank) {
        throw new PowerbankNotAvailableError(rental.powerbankId);
      }

      powerbank.status = PowerbankStatus.UNRETURNED;
      await manager.save(Powerbank, powerbank);
      await this.closeAsUnreturned(rental, actor.id, manager, reason);

      return rental;
    });
  }

  async closeForMissingPowerbank(
    powerbankId: string,
    actorId: string,
    manager: EntityManager,
  ): Promise<void> {
    const openRentals = await manager.find(Rental, {
      where: { powerbankId, status: In(OPEN_STATUSES) },
      lock: { mode: 'pessimistic_write' },
    });

    for (const rental of openRentals) {
      await this.closeAsUnreturned(rental, actorId, manager);
    }
  }

  async chargeReplacement(rentalId: string, actorId: string, reason?: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const rental = await manager.findOne(Rental, {
        where: { id: rentalId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!rental) {
        throw new RentalNotFoundError(rentalId);
      }

      if (rental.status !== RentalStatus.UNRETURNED) {
        throw new RentalNotUnreturnedError(rentalId);
      }

      const existingCharge = await manager.findOne(RentalCharge, {
        where: { rentalId: rental.id, chargeType: RentalChargeType.REPLACEMENT },
      });
      if (existingCharge) {
        throw new ReplacementAlreadyChargedError(rentalId);
      }

      const powerbank = await manager.findOne(Powerbank, {
        where: { id: rental.powerbankId },
      });

      if (!powerbank) {
        throw new PowerbankNotAvailableError(rental.powerbankId);
      }

      const replacementAmount = Number(powerbank.replacementPriceAmount);
      const currency = powerbank.replacementPriceCurrency as 'NGN' | 'USD';

      const walletBalance = await this.ledgerService.getBalanceForUpdate(
        userWalletRef(rental.userId, currency),
        currency,
        manager,
      );
      const paidNow = Math.min(Math.max(walletBalance.amount, 0), replacementAmount);
      const deficit = replacementAmount - paidNow;

      const posting =
        paidNow > 0
          ? await this.ledgerService.postTransaction(
              [
                {
                  accountRef: userWalletRef(rental.userId, currency),
                  direction: EntryDirection.DEBIT,
                  money: Money.of(paidNow, currency),
                },
                {
                  accountRef: rentalRevenueRef(),
                  direction: EntryDirection.CREDIT,
                  money: Money.of(paidNow, currency),
                },
              ],
              {
                idempotencyKey: `rental-replacement:${rentalId}`,
                correlationId: rentalId,
              },
              manager,
            )
          : null;

      if (deficit > 0) {
        await manager.save(
          OutstandingBalance,
          manager.create(OutstandingBalance, {
            userId: rental.userId,
            amount: deficit.toString(),
            currency,
            reason: OutstandingBalanceReason.REPLACEMENT_CHARGE,
            rentalId: rental.id,
            clearedAt: null,
          }),
        );
      }

      await manager.save(
        RentalCharge,
        manager.create(RentalCharge, {
          rentalId: rental.id,
          chargeType: RentalChargeType.REPLACEMENT,
          amount: replacementAmount.toString(),
          currency,
          chargedAt: new Date(),
          ledgerPostingId: posting?.id ?? null,
          reason,
          reversedAt: null,
        }),
      );

      await this.auditService.record(
        {
          actorId,
          action: 'rental.charge_replacement',
          entityType: 'Rental',
          entityId: rental.id,
          reason,
          after: { replacementAmount, paidNow, deficit, currency },
        },
        manager,
      );
    });
  }

  async reverseReplacement(rentalId: string, actorId: string, reason?: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const rental = await manager.findOne(Rental, {
        where: { id: rentalId },
      });

      if (!rental) {
        throw new RentalNotFoundError(rentalId);
      }

      const replacementCharge = await manager.findOne(RentalCharge, {
        where: {
          rentalId: rental.id,
          chargeType: RentalChargeType.REPLACEMENT,
        },
      });

      if (!replacementCharge) {
        throw new ReplacementChargeNotFoundError(rentalId);
      }

      if (replacementCharge.reversedAt) {
        throw new ReplacementAlreadyReversedError(rentalId);
      }

      const amount = Number(replacementCharge.amount);
      const currency = replacementCharge.currency as 'NGN' | 'USD';

      const outstandingBalance = await manager.findOne(OutstandingBalance, {
        where: {
          userId: rental.userId,
          rentalId: rental.id,
          reason: OutstandingBalanceReason.REPLACEMENT_CHARGE,
        },
      });
      const deficit = outstandingBalance ? Number(outstandingBalance.amount) : 0;
      const paidUpFront = replacementCharge.ledgerPostingId ? amount - deficit : 0;
      const collectedLater = outstandingBalance?.clearedAt ? deficit : 0;
      const refund = paidUpFront + collectedLater;

      if (refund > 0) {
        await this.ledgerService.postTransaction(
          [
            {
              accountRef: userWalletRef(rental.userId, currency),
              direction: EntryDirection.CREDIT,
              money: Money.of(refund, currency),
            },
            {
              accountRef: rentalRevenueRef(),
              direction: EntryDirection.DEBIT,
              money: Money.of(refund, currency),
            },
          ],
          {
            idempotencyKey: `rental-replacement-reversal:${rentalId}`,
            correlationId: rentalId,
          },
          manager,
        );
      }

      if (outstandingBalance && !outstandingBalance.clearedAt) {
        outstandingBalance.clearedAt = new Date();
        await manager.save(OutstandingBalance, outstandingBalance);
      }

      replacementCharge.reversedAt = new Date();
      await manager.save(RentalCharge, replacementCharge);

      await this.auditService.record(
        {
          actorId,
          action: 'rental.reverse_replacement',
          entityType: 'Rental',
          entityId: rental.id,
          reason,
          after: { chargedAmount: amount, refundedAmount: refund, currency },
        },
        manager,
      );
    });
  }

  async runOverdueAccrual(): Promise<void> {
    const openRentals = await this.rentals.find({ where: { status: In(OPEN_STATUSES) } });
    const now = new Date();

    for (const rental of openRentals) {
      if (now <= rental.dueAt) {
        continue;
      }

      try {
        await this.accrueOverage(rental.id, now);
      } catch (error) {
        this.logger.error(`Could not charge late fees for rental ${rental.id}: ${String(error)}`);
      }
    }
  }

  private async accrueOverage(rentalId: string, now: Date): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const lockedRental = await manager.findOne(Rental, {
        where: { id: rentalId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!lockedRental || !OPEN_STATUSES.includes(lockedRental.status)) {
        return;
      }

      const msOverdue = now.getTime() - lockedRental.dueAt.getTime();
      const hoursOverdue = Math.min(Math.floor(msOverdue / 3600000), 24);

      if (hoursOverdue === 0) {
        return;
      }

      const existingOverageCharges = await manager.find(RentalCharge, {
        where: {
          rentalId: lockedRental.id,
          chargeType: RentalChargeType.OVERAGE,
        },
      });

      const alreadyCharged = existingOverageCharges.reduce(
        (sum, charge) => sum + Number(charge.amount),
        0,
      );

      const shouldHaveCharged = Math.min(
        hoursOverdue * Number(lockedRental.hourlyOverageAmount),
        Number(lockedRental.maxOverageAmount),
      );
      const delta = shouldHaveCharged - alreadyCharged;

      if (delta <= 0) {
        if (hoursOverdue >= 24) {
          lockedRental.status = RentalStatus.UNRETURNED;
          await manager.save(Rental, lockedRental);

          const powerbank = await manager.findOne(Powerbank, {
            where: { id: lockedRental.powerbankId },
          });
          if (powerbank) {
            powerbank.status = PowerbankStatus.UNRETURNED;
            await manager.save(Powerbank, powerbank);
          }
          await this.recognizeBaseCharge(lockedRental, manager);
        }
        return;
      }

      const chargeMoney = Money.of(delta, 'NGN');
      const walletBalance = await this.ledgerService.getBalanceForUpdate(
        userWalletRef(lockedRental.userId, 'NGN'),
        'NGN',
        manager,
      );

      let posting;
      if (walletBalance.amount >= delta) {
        posting = await this.ledgerService.postTransaction(
          [
            {
              accountRef: userWalletRef(lockedRental.userId, 'NGN'),
              direction: EntryDirection.DEBIT,
              money: chargeMoney,
            },
            {
              accountRef: rentalRevenueRef(),
              direction: EntryDirection.CREDIT,
              money: chargeMoney,
            },
          ],
          {
            idempotencyKey: `rental-overage:${lockedRental.id}:${hoursOverdue}`,
            correlationId: lockedRental.id,
          },
          manager,
        );
      } else {
        await manager.save(
          OutstandingBalance,
          manager.create(OutstandingBalance, {
            userId: lockedRental.userId,
            amount: delta.toString(),
            currency: 'NGN',
            reason: OutstandingBalanceReason.RENTAL_OVERAGE,
            rentalId: lockedRental.id,
            clearedAt: null,
          }),
        );
      }

      await manager.save(
        RentalCharge,
        manager.create(RentalCharge, {
          rentalId: lockedRental.id,
          chargeType: RentalChargeType.OVERAGE,
          amount: delta.toString(),
          currency: 'NGN',
          chargedAt: now,
          ledgerPostingId: posting?.id ?? null,
          reason: null,
        }),
      );

      const newTotalCharged = Number(lockedRental.totalChargedAmount) + delta;
      lockedRental.totalChargedAmount = newTotalCharged.toString();

      if (hoursOverdue >= 24) {
        lockedRental.status = RentalStatus.UNRETURNED;
        const powerbank = await manager.findOne(Powerbank, {
          where: { id: lockedRental.powerbankId },
        });
        if (powerbank) {
          powerbank.status = PowerbankStatus.UNRETURNED;
          await manager.save(Powerbank, powerbank);
        }
        await this.recognizeBaseCharge(lockedRental, manager);
      } else if (lockedRental.status === RentalStatus.ACTIVE) {
        lockedRental.status = RentalStatus.OVERDUE;
        const powerbank = await manager.findOne(Powerbank, {
          where: { id: lockedRental.powerbankId },
        });
        if (powerbank && powerbank.status === PowerbankStatus.RENTED) {
          powerbank.status = PowerbankStatus.OVERDUE;
          await manager.save(Powerbank, powerbank);
        }
      }

      await manager.save(Rental, lockedRental);
    });
  }

  private async hasLateRental(customerId: string): Promise<boolean> {
    const lateRentals = await this.rentals.find({
      where: [
        { userId: customerId, status: In(LATE_STATUSES) },
        { userId: customerId, status: RentalStatus.ACTIVE, dueAt: LessThan(new Date()) },
      ],
    });

    if (lateRentals.length === 0) {
      return false;
    }

    const replaced = await this.rentalCharges.countBy({
      rentalId: In(lateRentals.map((rental) => rental.id)),
      chargeType: RentalChargeType.REPLACEMENT,
      reversedAt: IsNull(),
    });

    return replaced < lateRentals.length;
  }

  private async closeAsUnreturned(
    rental: Rental,
    actorId: string,
    manager: EntityManager,
    reason?: string,
  ): Promise<void> {
    rental.status = RentalStatus.UNRETURNED;
    await manager.save(Rental, rental);
    await this.recognizeBaseCharge(rental, manager);

    await this.auditService.record(
      {
        actorId,
        action: 'rental.mark_unreturned',
        entityType: 'Rental',
        entityId: rental.id,
        reason,
        after: { status: RentalStatus.UNRETURNED },
      },
      manager,
    );
  }

  private async assertShopAccess(actor: AuthenticatedUser, shopId: string): Promise<void> {
    if (actor.role !== UserRole.STAFF) {
      return;
    }
    const shopIds = await this.shopsService.getStaffShopIds(actor.id);
    if (!shopIds.includes(shopId)) {
      throw new ShopAccessDeniedError();
    }
  }

  private async recognizeBaseCharge(rental: Rental, manager: EntityManager): Promise<void> {
    const baseMoney = Money.of(Number(rental.baseChargeAmount), rental.baseChargeCurrency as 'NGN' | 'USD');
    await this.ledgerService.postTransaction(
      [
        {
          accountRef: rentalHoldingRef(rental.id),
          direction: EntryDirection.DEBIT,
          money: baseMoney,
        },
        {
          accountRef: rentalRevenueRef(),
          direction: EntryDirection.CREDIT,
          money: baseMoney,
        },
      ],
      {
        idempotencyKey: `rental-base-recognize:${rental.id}`,
        correlationId: rental.id,
      },
      manager,
    );
  }
}
