import { randomUUID } from 'node:crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { platformFeeTermsFor, type InvitePreviewResponse } from '@mezzo/shared-types';
import { Escrow } from '../database/entities/escrow.entity';
import { EscrowTerms } from '../database/entities/escrow-terms.entity';
import { EscrowParty } from '../database/entities/escrow-party.entity';
import { Invite } from '../database/entities/invite.entity';
import { EvidenceItem } from '../database/entities/evidence-item.entity';
import { EvidenceFlag } from '../database/entities/evidence-flag.entity';
import { EscrowEvent } from '../database/entities/escrow-event.entity';
import { EscrowState } from './entities/escrow-state.enum';
import { EscrowRole, opposite } from './entities/escrow-role.enum';
import { EscrowStateMachine } from './escrow-state-machine';
import { CreateEscrowDto, ListEscrowsQuery, UpdateEscrowTermsDto } from './dto/escrow.schemas';
import { Money } from '../../platform/common/money/money';
import { NotEscrowPartyError } from './errors/not-escrow-party.error';
import { TermsChangedError } from './errors/terms-changed.error';
import { TermsFrozenError } from './errors/terms-frozen.error';
import { EscrowFullError } from './errors/escrow-full.error';
import { CannotJoinOwnEscrowError } from './errors/cannot-join-own-escrow.error';
import { InviteNotFoundError } from './errors/invite-not-found.error';
import { InviteNoLongerValidError } from './errors/invite-no-longer-valid.error';
import { MissingCreationEvidenceError } from './errors/missing-creation-evidence.error';
import { IllegalTransitionError } from './errors/illegal-transition.error';
import { EvidencePhase } from '../evidence/entities/evidence-phase.enum';
import { toEvidenceItemResponse } from '../evidence/dto/evidence-response';
import { STORAGE_PROVIDER, StorageProvider } from '../../platform/storage/storage-provider.interface';
import { NotificationsService } from '../../platform/notifications/notifications.service';
import { NotificationEventType } from '../../platform/notifications/entities/notification-event-type.enum';
import { toEscrowTermsResponse } from './dto/escrow-response';

const COUNTERPARTY_JOINED_EVENT = 'COUNTERPARTY_JOINED';

const EDITABLE_STATES: ReadonlySet<EscrowState> = new Set([
  EscrowState.DRAFT,
  EscrowState.PENDING_COUNTERPARTY,
]);

@Injectable()
export class EscrowService {
  constructor(
    @InjectRepository(Escrow)
    private readonly escrows: Repository<Escrow>,
    @InjectRepository(EscrowTerms)
    private readonly terms: Repository<EscrowTerms>,
    @InjectRepository(EscrowParty)
    private readonly parties: Repository<EscrowParty>,
    @InjectRepository(Invite)
    private readonly invites: Repository<Invite>,
    @InjectRepository(EvidenceItem)
    private readonly evidenceItems: Repository<EvidenceItem>,
    @InjectRepository(EvidenceFlag)
    private readonly evidenceFlags: Repository<EvidenceFlag>,
    @InjectRepository(EscrowEvent)
    private readonly escrowEvents: Repository<EscrowEvent>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly stateMachine: EscrowStateMachine,
    private readonly configService: ConfigService,
    private readonly notificationsService: NotificationsService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(STORAGE_PROVIDER)
    private readonly storage: StorageProvider,
  ) {}

  private async generateEscrowCode(manager: EntityManager): Promise<string> {
    const [{ value }] = await manager.query<[{ value: string }]>(
      "SELECT nextval('escrow_code_seq') AS value",
    );
    return `ESC-${value.padStart(6, '0')}`;
  }

  async createDraft(initiatorId: string, dto: CreateEscrowDto): Promise<Escrow> {
    const price = Money.of(dto.price.amount, dto.price.currency);

    return this.dataSource.transaction(async (manager) => {
      const code = await this.generateEscrowCode(manager);
      const escrow = await manager.save(Escrow, manager.create(Escrow, { code }));

      await manager.save(
        EscrowTerms,
        manager.create(EscrowTerms, {
          escrowId: escrow.id,
          priceAmount: price.amount,
          priceCurrency: price.currency,
          inspectionWindowHours: dto.inspectionWindowHours,
          deliveryMethod: dto.deliveryMethod,
          itemDescription: dto.itemDescription,
          ...platformFeeTermsFor(price.currency),
          requiresVerification: dto.requiresVerification,
          agreementText: dto.agreementText ?? null,
        }),
      );

      await manager.save(
        EscrowParty,
        manager.create(EscrowParty, {
          escrowId: escrow.id,
          userId: initiatorId,
          role: dto.role as EscrowRole,
          termsAcceptedAt: null,
        }),
      );

      return escrow;
    });
  }

  async invite(escrowId: string, actorId: string): Promise<Invite> {
    await this.assertIsParty(escrowId, actorId);

    const creationEvidenceCount = await this.evidenceItems.count({
      where: { escrowId, phase: EvidencePhase.AT_CREATION },
    });
    if (creationEvidenceCount === 0) {
      throw new MissingCreationEvidenceError();
    }

    const escrow = await this.stateMachine.transition(escrowId, EscrowState.PENDING_COUNTERPARTY, {
      actorId,
      reason: 'Initiator invited a counterparty',
    });

    await this.notificationsService.notify({
      escrowId,
      sourceEventId: `${escrowId}_${escrow.state}_${escrow.version}`,
      eventType: NotificationEventType.ESCROW_CREATED,
      recipientUserIds: [actorId],
    });

    const expiryHours = this.configService.getOrThrow<number>('ESCROW_INVITE_EXPIRY_HOURS');
    const invite = this.invites.create({
      escrowId,
      token: randomUUID(),
      expiresAt: new Date(Date.now() + expiryHours * 60 * 60 * 1000),
      usedAt: null,
      usedByUserId: null,
    });

    return this.invites.save(invite);
  }

  private async validInviteOrThrow(token: string): Promise<{ invite: Invite; escrow: Escrow }> {
    const invite = await this.invites.findOne({ where: { token } });
    if (!invite) {
      throw new InviteNotFoundError();
    }
    if (invite.usedAt) {
      throw new InviteNoLongerValidError('used');
    }
    if (invite.expiresAt.getTime() < Date.now()) {
      throw new InviteNoLongerValidError('expired');
    }

    const escrow = await this.escrows.findOne({ where: { id: invite.escrowId } });
    if (!escrow) {
      throw new NotFoundException('Escrow not found');
    }
    if (escrow.state !== EscrowState.PENDING_COUNTERPARTY) {
      throw new InviteNoLongerValidError('escrow_unavailable');
    }

    return { invite, escrow };
  }

  async previewInvite(token: string): Promise<InvitePreviewResponse> {
    const { invite, escrow } = await this.validInviteOrThrow(token);

    const [existingParties, terms, evidenceItems] = await Promise.all([
      this.parties.find({ where: { escrowId: escrow.id } }),
      this.terms.findOne({ where: { escrowId: escrow.id } }),
      this.evidenceItems.find({
        where: { escrowId: escrow.id, phase: EvidencePhase.AT_CREATION },
        order: { createdAt: 'ASC', id: 'ASC' },
      }),
    ]);

    if (!terms || existingParties.length === 0) {
      throw new NotFoundException('Escrow terms not found');
    }

    const itemIds = evidenceItems.map((item) => item.id);
    const flags =
      itemIds.length > 0 ? await this.evidenceFlags.find({ where: { evidenceItemId: In(itemIds) } }) : [];

    const evidence = await Promise.all(
      evidenceItems.map(async (item) => {
        const url = await this.storage.getPresignedDownloadUrl(item.storageKey);
        return toEvidenceItemResponse(item, flags, url);
      }),
    );

    return {
      escrowId: escrow.id,
      initiatorRole: existingParties[0].role,
      terms: toEscrowTermsResponse(terms),
      evidence,
      expiresAt: invite.expiresAt,
    };
  }

  async getEvents(escrowId: string): Promise<EscrowEvent[]> {
    return this.escrowEvents.find({
      where: { escrowId },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
  }

  async acceptInvite(token: string, userId: string): Promise<Escrow> {
    const { invite, escrow } = await this.validInviteOrThrow(token);

    const existingParties = await this.parties.find({ where: { escrowId: invite.escrowId } });
    if (existingParties.length >= 2) {
      throw new EscrowFullError();
    }
    if (existingParties.some((party) => party.userId === userId)) {
      throw new CannotJoinOwnEscrowError();
    }

    const initiatorRole = existingParties[0].role;

    await this.dataSource.transaction(async (manager) => {
      await manager.save(
        EscrowParty,
        manager.create(EscrowParty, {
          escrowId: invite.escrowId,
          userId,
          role: opposite(initiatorRole),
          termsAcceptedAt: null,
        }),
      );

      invite.usedAt = new Date();
      invite.usedByUserId = userId;
      await manager.save(Invite, invite);
    });

    this.eventEmitter.emit('escrow.updated', {
      escrowId: invite.escrowId,
      eventType: COUNTERPARTY_JOINED_EVENT,
      occurredAt: new Date(),
    });

    return escrow;
  }

  async acceptTerms(escrowId: string, userId: string, reviewedVersion: number): Promise<Escrow> {
    const { escrow, agreedUserIds } = await this.dataSource.transaction(async (manager) => {
      const current = await this.lockEscrow(manager, escrowId);
      const party = await manager.findOne(EscrowParty, { where: { escrowId, userId } });
      if (!party) {
        throw new NotEscrowPartyError();
      }
      if (current.state !== EscrowState.PENDING_COUNTERPARTY) {
        throw new IllegalTransitionError(current.state, EscrowState.AGREED);
      }
      if (current.version !== reviewedVersion) {
        throw new TermsChangedError();
      }

      if (party.termsAcceptedAt === null) {
        party.termsAcceptedAt = new Date();
        await manager.save(EscrowParty, party);
      }

      const allParties = await manager.find(EscrowParty, { where: { escrowId } });
      const bothAccepted =
        allParties.length === 2 && allParties.every((row) => row.termsAcceptedAt !== null);
      if (!bothAccepted) {
        return { escrow: current, agreedUserIds: null };
      }

      const agreed = await this.stateMachine.transition(
        escrowId,
        EscrowState.AGREED,
        { actorId: userId, reason: 'Both parties accepted terms' },
        manager,
      );
      return { escrow: agreed, agreedUserIds: allParties.map((row) => row.userId) };
    });

    if (agreedUserIds) {
      await this.notificationsService.notify({
        escrowId,
        sourceEventId: `${escrowId}_${escrow.state}_${escrow.version}`,
        eventType: NotificationEventType.AGREED,
        recipientUserIds: agreedUserIds,
      });
    }

    return escrow;
  }

  async updateTerms(
    escrowId: string,
    actorId: string,
    dto: UpdateEscrowTermsDto,
  ): Promise<EscrowTerms> {
    return this.dataSource.transaction(async (manager) => {
      const escrow = await this.lockEscrow(manager, escrowId);
      if (!EDITABLE_STATES.has(escrow.state)) {
        throw new TermsFrozenError();
      }

      const party = await manager.findOne(EscrowParty, { where: { escrowId, userId: actorId } });
      if (!party) {
        throw new NotEscrowPartyError();
      }

      const terms = await manager.findOne(EscrowTerms, { where: { escrowId } });
      if (!terms) {
        throw new NotFoundException('Escrow terms not found');
      }

      const price = Money.of(dto.price.amount, dto.price.currency);
      terms.priceAmount = price.amount;
      terms.priceCurrency = price.currency;
      terms.inspectionWindowHours = dto.inspectionWindowHours;
      terms.deliveryMethod = dto.deliveryMethod;
      terms.itemDescription = dto.itemDescription;
      Object.assign(terms, platformFeeTermsFor(price.currency));
      terms.requiresVerification = dto.requiresVerification;
      terms.agreementText = dto.agreementText ?? null;

      const saved = await manager.save(EscrowTerms, terms);
      await manager.update(EscrowParty, { escrowId }, { termsAcceptedAt: null });
      await manager.update(Escrow, { id: escrowId }, { version: () => 'version + 1' });
      return saved;
    });
  }

  private async lockEscrow(manager: EntityManager, escrowId: string): Promise<Escrow> {
    const escrow = await manager.findOne(Escrow, {
      where: { id: escrowId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!escrow) {
      throw new NotFoundException('Escrow not found');
    }
    return escrow;
  }

  async cancel(escrowId: string, actorId: string): Promise<Escrow> {
    return this.stateMachine.transitionIdempotent(escrowId, EscrowState.CANCELLED, {
      actorId,
      reason: 'Cancelled by a party',
    });
  }

  async getDetail(
    escrowId: string,
  ): Promise<{ escrow: Escrow; terms: EscrowTerms | null; parties: EscrowParty[] }> {
    const escrow = await this.escrows.findOne({ where: { id: escrowId } });
    if (!escrow) {
      throw new NotFoundException('Escrow not found');
    }

    const [terms, parties] = await Promise.all([
      this.terms.findOne({ where: { escrowId } }),
      this.parties.find({ where: { escrowId } }),
    ]);

    return { escrow, terms, parties };
  }

  async listEscrowIdsForUser(userId: string): Promise<string[]> {
    const parties = await this.parties.find({ where: { userId }, select: { escrowId: true } });
    return parties.map((party) => party.escrowId);
  }

  async listForUser(
    userId: string,
    query: ListEscrowsQuery,
  ): Promise<{
    items: { escrow: Escrow; terms: EscrowTerms | null; parties: EscrowParty[] }[];
    total: number;
  }> {
    const qb = this.escrows
      .createQueryBuilder('escrow')
      .innerJoin(EscrowParty, 'party', 'party.escrowId = escrow.id AND party.userId = :userId', {
        userId,
      })
      .leftJoin(EscrowTerms, 'terms', 'terms.escrowId = escrow.id');

    if (query.state) {
      qb.andWhere('escrow.state = :state', { state: query.state });
    }

    if (query.search) {
      qb.andWhere('(escrow.code ILIKE :search OR terms.itemDescription ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const total = await qb.getCount();

    const sortColumn =
      query.sortBy === 'price'
        ? 'terms.priceAmount'
        : query.sortBy === 'createdAt'
          ? 'escrow.createdAt'
          : 'escrow.updatedAt';

    const escrows = await qb
      .orderBy(sortColumn, query.sortDir === 'asc' ? 'ASC' : 'DESC')
      .addOrderBy('escrow.id', 'ASC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize)
      .getMany();

    if (escrows.length === 0) {
      return { items: [], total };
    }

    const escrowIds = escrows.map((escrow) => escrow.id);
    const [terms, parties] = await Promise.all([
      this.terms.find({ where: { escrowId: In(escrowIds) } }),
      this.parties.find({ where: { escrowId: In(escrowIds) } }),
    ]);

    const termsByEscrow = new Map(terms.map((row) => [row.escrowId, row]));
    const partiesByEscrow = new Map<string, EscrowParty[]>();
    for (const party of parties) {
      const group = partiesByEscrow.get(party.escrowId);
      if (group) {
        group.push(party);
      } else {
        partiesByEscrow.set(party.escrowId, [party]);
      }
    }

    return {
      items: escrows.map((escrow) => ({
        escrow,
        terms: termsByEscrow.get(escrow.id) ?? null,
        parties: partiesByEscrow.get(escrow.id) ?? [],
      })),
      total,
    };
  }

  async listAll(
    state?: EscrowState,
  ): Promise<{ escrow: Escrow; terms: EscrowTerms | null; parties: EscrowParty[] }[]> {
    const escrows = await this.escrows.find({
      where: state ? { state } : {},
      order: { updatedAt: 'DESC' },
    });

    if (escrows.length === 0) {
      return [];
    }

    const escrowIds = escrows.map((escrow) => escrow.id);
    const [terms, parties] = await Promise.all([
      this.terms.find({ where: { escrowId: In(escrowIds) } }),
      this.parties.find({ where: { escrowId: In(escrowIds) } }),
    ]);

    const termsByEscrow = new Map(terms.map((row) => [row.escrowId, row]));
    const partiesByEscrow = new Map<string, EscrowParty[]>();
    for (const party of parties) {
      const group = partiesByEscrow.get(party.escrowId);
      if (group) {
        group.push(party);
      } else {
        partiesByEscrow.set(party.escrowId, [party]);
      }
    }

    return escrows.map((escrow) => ({
      escrow,
      terms: termsByEscrow.get(escrow.id) ?? null,
      parties: partiesByEscrow.get(escrow.id) ?? [],
    }));
  }

  async assertIsParty(escrowId: string, userId: string): Promise<void> {
    const party = await this.parties.findOne({ where: { escrowId, userId } });
    if (!party) {
      throw new NotEscrowPartyError();
    }
  }

  async hasEverBeenDisputed(escrowId: string): Promise<boolean> {
    const count = await this.escrowEvents.count({
      where: { escrowId, toState: EscrowState.DISPUTED },
    });
    return count > 0;
  }
}
