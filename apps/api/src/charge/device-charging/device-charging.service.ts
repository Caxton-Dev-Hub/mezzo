import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, FindOptionsWhere, In, Repository } from 'typeorm';
import {
  ChargeableDevice,
  chargeableDeviceSchema,
  DeviceChargingPaymentResponse,
  DeviceChargingPriceResponse,
  PayForDeviceChargingDto,
  UpdateDeviceChargingPriceDto,
} from '@mezzo/shared-types';
import { AuditService } from '../../platform/audit/audit.service';
import { Currency } from '../../platform/common/money/currency';
import { Money } from '../../platform/common/money/money';
import { AuthenticatedUser } from '../../platform/common/types/authenticated-user';
import { UserRole } from '../../platform/identity/users/entities/user-role.enum';
import { UsersService } from '../../platform/identity/users/users.service';
import { deviceChargingRevenueRef, userWalletRef } from '../../platform/ledger/account-refs';
import { EntryDirection } from '../../platform/ledger/entities/entry-direction.enum';
import { LedgerService } from '../../platform/ledger/ledger.service';
import { DeviceChargingPayment } from '../database/entities/device-charging-payment.entity';
import { DeviceChargingPrice } from '../database/entities/device-charging-price.entity';
import { ShopsService } from '../shops/shops.service';
import {
  DeviceChargingInsufficientBalanceError,
  DeviceChargingPriceChangedError,
  DeviceChargingRequestReusedError,
} from './device-charging.errors';

const HISTORY_LIMIT = 50;

@Injectable()
export class DeviceChargingService {
  constructor(
    @InjectRepository(DeviceChargingPrice)
    private readonly prices: Repository<DeviceChargingPrice>,
    @InjectRepository(DeviceChargingPayment)
    private readonly payments: Repository<DeviceChargingPayment>,
    private readonly shopsService: ShopsService,
    private readonly usersService: UsersService,
    private readonly ledgerService: LedgerService,
    private readonly auditService: AuditService,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  async listPrices(): Promise<DeviceChargingPriceResponse[]> {
    const order = chargeableDeviceSchema.options;
    const prices = await this.prices.find();
    return prices
      .sort((a, b) => order.indexOf(a.device) - order.indexOf(b.device))
      .map((price) => this.toPriceResponse(price));
  }

  async updatePrice(
    actorId: string,
    device: ChargeableDevice,
    dto: UpdateDeviceChargingPriceDto,
  ): Promise<DeviceChargingPriceResponse> {
    return this.dataSource.transaction(async (manager) => {
      const price = await manager.findOneOrFail(DeviceChargingPrice, {
        where: { device },
        lock: { mode: 'pessimistic_write' },
      });
      const before = this.priceOf(price).toJSON();

      price.priceAmount = dto.price.amount.toString();
      price.priceCurrency = dto.price.currency;
      const saved = await manager.save(DeviceChargingPrice, price);

      await this.auditService.record(
        {
          actorId,
          action: 'device_charging.price_updated',
          entityType: 'DeviceChargingPrice',
          entityId: device,
          before,
          after: dto.price,
        },
        manager,
      );

      return this.toPriceResponse(saved);
    });
  }

  async pay(customerId: string, dto: PayForDeviceChargingDto): Promise<DeviceChargingPaymentResponse> {
    await this.shopsService.getShop(dto.shopId);
    const payment = await this.dataSource.transaction((manager) =>
      this.postPayment(customerId, dto, manager),
    );
    const [response] = await this.toPaymentResponses([payment]);
    return response;
  }

  async listOwnPayments(customerId: string): Promise<DeviceChargingPaymentResponse[]> {
    return this.listPayments({ customerId });
  }

  async listShopPayments(actor: AuthenticatedUser): Promise<DeviceChargingPaymentResponse[]> {
    if (actor.role === UserRole.ADMIN) {
      return this.listPayments({});
    }
    return this.listPayments({ shopId: In(await this.shopsService.getStaffShopIds(actor.id)) });
  }

  private async postPayment(
    customerId: string,
    dto: PayForDeviceChargingDto,
    manager: EntityManager,
  ): Promise<DeviceChargingPayment> {
    const walletRef = userWalletRef(customerId, dto.unitPrice.currency);
    const wallet = await this.ledgerService.getBalanceForUpdate(walletRef, dto.unitPrice.currency, manager);

    const existing = await manager.findOne(DeviceChargingPayment, {
      where: { customerId, idempotencyKey: dto.idempotencyKey },
    });
    if (existing) {
      this.assertSameRequest(existing, dto);
      return existing;
    }

    const price = await manager.findOneOrFail(DeviceChargingPrice, { where: { device: dto.device } });
    const unitPrice = this.priceOf(price);
    if (!unitPrice.equals(Money.of(dto.unitPrice.amount, dto.unitPrice.currency))) {
      throw new DeviceChargingPriceChangedError(unitPrice.amount);
    }

    const total = Money.of(unitPrice.amount * dto.quantity, unitPrice.currency);
    if (wallet.amount < total.amount) {
      throw new DeviceChargingInsufficientBalanceError();
    }

    const id = randomUUID();
    const posting = await this.ledgerService.postTransaction(
      [
        { accountRef: walletRef, direction: EntryDirection.DEBIT, money: total },
        {
          accountRef: deviceChargingRevenueRef(total.currency),
          direction: EntryDirection.CREDIT,
          money: total,
        },
      ],
      { idempotencyKey: `device-charging:${id}`, correlationId: id },
      manager,
    );

    return manager.save(
      DeviceChargingPayment,
      manager.create(DeviceChargingPayment, {
        id,
        customerId,
        shopId: dto.shopId,
        device: dto.device,
        quantity: dto.quantity,
        unitPriceAmount: unitPrice.amount.toString(),
        totalAmount: total.amount.toString(),
        currency: total.currency,
        idempotencyKey: dto.idempotencyKey,
        ledgerPostingId: posting.id,
      }),
    );
  }

  private assertSameRequest(existing: DeviceChargingPayment, dto: PayForDeviceChargingDto): void {
    if (
      existing.shopId !== dto.shopId ||
      existing.device !== dto.device ||
      existing.quantity !== dto.quantity ||
      Number(existing.unitPriceAmount) !== dto.unitPrice.amount
    ) {
      throw new DeviceChargingRequestReusedError();
    }
  }

  private async listPayments(
    where: FindOptionsWhere<DeviceChargingPayment>,
  ): Promise<DeviceChargingPaymentResponse[]> {
    const payments = await this.payments.find({ where, order: { createdAt: 'DESC' }, take: HISTORY_LIMIT });
    return this.toPaymentResponses(payments);
  }

  private priceOf(price: DeviceChargingPrice): Money {
    return Money.of(Number(price.priceAmount), price.priceCurrency as Currency);
  }

  private toPriceResponse(price: DeviceChargingPrice): DeviceChargingPriceResponse {
    return {
      device: price.device,
      price: this.priceOf(price).toJSON(),
      updatedAt: price.updatedAt.toISOString(),
    };
  }

  private async toPaymentResponses(
    payments: DeviceChargingPayment[],
  ): Promise<DeviceChargingPaymentResponse[]> {
    const emails = await this.usersService.findEmailsByIds([
      ...new Set(payments.map((payment) => payment.customerId)),
    ]);
    return payments.map((payment) => ({
      id: payment.id,
      shopId: payment.shopId,
      customerEmail: emails.get(payment.customerId) ?? null,
      device: payment.device,
      quantity: payment.quantity,
      total: { amount: Number(payment.totalAmount), currency: payment.currency as Currency },
      createdAt: payment.createdAt.toISOString(),
    }));
  }
}
