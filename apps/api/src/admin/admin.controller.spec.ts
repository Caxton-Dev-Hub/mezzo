import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { monthlyRevenueQuerySchema, recentTransactionsQuerySchema } from '@mezzo/shared-types';
import { ZodValidationPipe } from '../platform/common/pipes/zod-validation.pipe';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

describe('AdminController', () => {
  let controller: AdminController;
  let service: jest.Mocked<Pick<AdminService, 'getMonthlyRevenue' | 'getRecentTransactions'>>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AdminController],
      providers: [
        {
          provide: AdminService,
          useValue: {
            getMonthlyRevenue: jest.fn().mockResolvedValue([]),
            getRecentTransactions: jest.fn().mockResolvedValue([]),
          },
        },
      ],
    }).compile();

    controller = module.get<AdminController>(AdminController);
    service = module.get(AdminService);
  });

  describe('getMonthlyRevenue', () => {
    const pipe = new ZodValidationPipe(monthlyRevenueQuerySchema);

    it.each([
      [{ months: '6' }, 6],
      [{}, 12],
      [{ months: '1' }, 1],
      [{ months: '120' }, 120],
    ])('passes %p through as %p months', async (raw, expected) => {
      await controller.getMonthlyRevenue(monthlyRevenueQuerySchema.parse(raw));

      expect(service.getMonthlyRevenue).toHaveBeenCalledWith(expected);
    });

    it.each(['abc', '0', '-5', '121', '999999999', '1.5', '12abc'])(
      'rejects months=%p with a 400 before reaching the service',
      (months) => {
        expect(() => pipe.transform({ months })).toThrow(BadRequestException);
        expect(service.getMonthlyRevenue).not.toHaveBeenCalled();
      },
    );
  });

  describe('getRecentTransactions', () => {
    const pipe = new ZodValidationPipe(recentTransactionsQuerySchema);

    it('defaults to 50 and passes a valid limit through', async () => {
      await controller.getRecentTransactions(recentTransactionsQuerySchema.parse({}));
      await controller.getRecentTransactions(recentTransactionsQuerySchema.parse({ limit: '10' }));

      expect(service.getRecentTransactions).toHaveBeenNthCalledWith(1, 50);
      expect(service.getRecentTransactions).toHaveBeenNthCalledWith(2, 10);
    });

    it.each(['abc', '0', '201'])('rejects limit=%p with a 400', (limit) => {
      expect(() => pipe.transform({ limit })).toThrow(BadRequestException);
    });
  });
});
