import { Test, TestingModule } from '@nestjs/testing';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

describe('AdminController', () => {
  let controller: AdminController;
  let service: AdminService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AdminController],
      providers: [
        {
          provide: AdminService,
          useValue: {
            getMonthlyRevenue: jest.fn().mockResolvedValue([]),
          },
        },
      ],
    }).compile();

    controller = module.get<AdminController>(AdminController);
    service = module.get<AdminService>(AdminService);
  });

  describe('getMonthlyRevenue', () => {
    it('should accept valid positive integer within bounds', async () => {
      await controller.getMonthlyRevenue('6');
      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(service.getMonthlyRevenue).toHaveBeenCalledWith(6);
    });

    it('should use default value of 12 when no parameter provided', async () => {
      await controller.getMonthlyRevenue(undefined);
      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(service.getMonthlyRevenue).toHaveBeenCalledWith(12);
    });

    it('should accept minimum valid value (1)', async () => {
      await controller.getMonthlyRevenue('1');
      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(service.getMonthlyRevenue).toHaveBeenCalledWith(1);
    });

    it('should accept maximum valid value (120)', async () => {
      await controller.getMonthlyRevenue('120');
      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(service.getMonthlyRevenue).toHaveBeenCalledWith(120);
    });

    it('should reject NaN (invalid string)', async () => {
      await expect(controller.getMonthlyRevenue('abc')).rejects.toThrow(
        'Invalid months parameter: must be an integer between 1 and 120, received: abc',
      );
      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(service.getMonthlyRevenue).not.toHaveBeenCalled();
    });

    it('should reject negative numbers', async () => {
      await expect(controller.getMonthlyRevenue('-5')).rejects.toThrow(
        'Invalid months parameter: must be an integer between 1 and 120, received: -5',
      );
      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(service.getMonthlyRevenue).not.toHaveBeenCalled();
    });

    it('should reject zero', async () => {
      await expect(controller.getMonthlyRevenue('0')).rejects.toThrow(
        'Invalid months parameter: must be an integer between 1 and 120, received: 0',
      );
      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(service.getMonthlyRevenue).not.toHaveBeenCalled();
    });

    it('should reject values exceeding maximum (121)', async () => {
      await expect(controller.getMonthlyRevenue('121')).rejects.toThrow(
        'Invalid months parameter: must be an integer between 1 and 120, received: 121',
      );
      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(service.getMonthlyRevenue).not.toHaveBeenCalled();
    });

    it('should reject excessively large values', async () => {
      await expect(controller.getMonthlyRevenue('10000')).rejects.toThrow(
        'Invalid months parameter: must be an integer between 1 and 120, received: 10000',
      );
      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(service.getMonthlyRevenue).not.toHaveBeenCalled();
    });

    it('should reject decimal numbers', async () => {
      await expect(controller.getMonthlyRevenue('12.5')).rejects.toThrow(
        'Invalid months parameter: must be an integer between 1 and 120, received: 12.5',
      );
      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(service.getMonthlyRevenue).not.toHaveBeenCalled();
    });

    it('should reject malformed numbers', async () => {
      await expect(controller.getMonthlyRevenue('12.5.7')).rejects.toThrow(
        'Invalid months parameter: must be an integer between 1 and 120, received: 12.5.7',
      );
      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(service.getMonthlyRevenue).not.toHaveBeenCalled();
    });
  });
});
