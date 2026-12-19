import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ShopsService } from './shops.service';
import { CurrentUser } from '../../platform/common/decorators/current-user.decorator';
import { Roles } from '../../platform/common/decorators/roles.decorator';
import { Public } from '../../platform/common/decorators/public.decorator';
import { ZodValidationPipe } from '../../platform/common/pipes/zod-validation.pipe';
import { UuidValidationPipe } from '../../platform/common/pipes/uuid-validation.pipe';
import { AuthenticatedUser } from '../../platform/common/types/authenticated-user';
import { UserRole } from '../../platform/identity/users/entities/user-role.enum';
import { STORAGE_PROVIDER, StorageProvider } from '../../platform/storage/storage-provider.interface';
import { VerificationSubmissionStatus } from '../database/entities/verification-submission.entity';
import {
  presignVerificationPhotoSchema,
  type DeleteShopResponse,
  type PresignVerificationPhotoDto,
  type PresignVerificationPhotoResponse,
  type ShopDirectoryEntry,
} from '@mezzo/shared-types';
import {
  createShopSchema,
  CreateShopDto,
  deleteShopSchema,
  DeleteShopDto,
  assignStaffSchema,
  AssignStaffDto,
  submitVerificationSchema,
  SubmitVerificationDto,
  reviewVerificationSchema,
  ReviewVerificationDto,
} from './dto/shops.schemas';
import {
  ShopResponse,
  toShopResponse,
  StaffAssignmentResponse,
  toStaffAssignmentResponse,
  VerificationSubmissionResponse,
  toVerificationSubmissionResponse,
} from './dto/shops-response';

@Controller('shops')
export class ShopsController {
  constructor(
    private readonly shopsService: ShopsService,
    @Inject(STORAGE_PROVIDER)
    private readonly storage: StorageProvider,
  ) {}

  @Post()
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.CREATED)
  async createShop(
    @Body(new ZodValidationPipe(createShopSchema)) dto: CreateShopDto,
  ): Promise<ShopResponse> {
    const shop = await this.shopsService.createShop(dto);
    return toShopResponse(shop);
  }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  async listShops(@CurrentUser() currentUser: AuthenticatedUser): Promise<ShopResponse[]> {
    const shops = await this.shopsService.listShops(currentUser);
    return shops.map(toShopResponse);
  }

  @Public()
  @Get('directory')
  async listDirectory(): Promise<ShopDirectoryEntry[]> {
    const shops = await this.shopsService.listDirectory();
    return shops.map((shop) => ({ id: shop.id, name: shop.name, location: shop.location }));
  }

  @Post('verifications/presign')
  @HttpCode(HttpStatus.OK)
  presignVerificationPhoto(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body(new ZodValidationPipe(presignVerificationPhotoSchema)) dto: PresignVerificationPhotoDto,
  ): Promise<PresignVerificationPhotoResponse> {
    return this.shopsService.presignVerificationPhoto(currentUser.id, dto);
  }

  @Get('verifications/me')
  async getOwnVerification(
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<{ verification: VerificationSubmissionResponse | null }> {
    const submission = await this.shopsService.getLatestVerification(currentUser.id);
    return { verification: submission ? toVerificationSubmissionResponse(submission) : null };
  }
  @Post('verifications')
  @HttpCode(HttpStatus.CREATED)
  async submitVerification(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body(new ZodValidationPipe(submitVerificationSchema)) dto: SubmitVerificationDto,
  ): Promise<VerificationSubmissionResponse> {
    const submission = await this.shopsService.submitVerification(currentUser.id, dto);
    return toVerificationSubmissionResponse(submission);
  }

  @Get('verifications')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  async listVerificationSubmissions(
    @Query('status') status?: string,
  ): Promise<VerificationSubmissionResponse[]> {
    const validStatus = status
      ? (status.toUpperCase() as VerificationSubmissionStatus)
      : undefined;
    const submissions = await this.shopsService.listVerificationSubmissions(validStatus);
    return submissions.map(toVerificationSubmissionResponse);
  }

  @Get('verifications/:id')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  async getVerification(@Param('id') id: string): Promise<VerificationSubmissionResponse> {
    const verification = await this.shopsService.getVerification(id);
    return toVerificationSubmissionResponse(verification);
  }

  @Post('verifications/:id/approve')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  async approveVerification(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(reviewVerificationSchema)) dto: ReviewVerificationDto,
  ): Promise<VerificationSubmissionResponse> {
    const verification = await this.shopsService.approveVerification(currentUser.id, id, dto);
    return toVerificationSubmissionResponse(verification);
  }

  @Post('verifications/:id/reject')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  async rejectVerification(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(reviewVerificationSchema)) dto: ReviewVerificationDto,
  ): Promise<VerificationSubmissionResponse> {
    const verification = await this.shopsService.rejectVerification(currentUser.id, id, dto);
    return toVerificationSubmissionResponse(verification);
  }

  @Get('verifications/:id/photo')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  async getVerificationPhoto(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<{ url: string }> {
    const photoStorageKey = await this.shopsService.getVerificationPhotoKey(
      id,
      currentUser.id,
      currentUser.role,
    );
    const url = await this.storage.getPresignedDownloadUrl(photoStorageKey);
    return { url };
  }

  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  async getShop(@Param('id') id: string): Promise<ShopResponse> {
    const shop = await this.shopsService.getShop(id);
    return toShopResponse(shop);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  deleteShop(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id', UuidValidationPipe) id: string,
    @Body(new ZodValidationPipe(deleteShopSchema)) dto: DeleteShopDto,
  ): Promise<DeleteShopResponse> {
    return this.shopsService.deleteShop(currentUser.id, id, dto);
  }

  @Get(':id/staff')
  @Roles(UserRole.ADMIN)
  async getShopStaff(@Param('id') shopId: string): Promise<StaffAssignmentResponse[]> {
    const staffData = await this.shopsService.getShopStaff(shopId);
    return staffData.map(({ assignment, user }) => toStaffAssignmentResponse(assignment, user.email));
  }

  @Post(':id/staff')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.CREATED)
  async assignStaff(
    @Param('id') shopId: string,
    @Body(new ZodValidationPipe(assignStaffSchema)) dto: AssignStaffDto,
  ): Promise<StaffAssignmentResponse> {
    const assignment = await this.shopsService.assignStaff(shopId, dto.userId);
    const user = await this.shopsService.getUserForAssignment(dto.userId);
    return toStaffAssignmentResponse(assignment, user.email);
  }

  @Delete(':shopId/staff/:userId')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeStaff(@Param('shopId') shopId: string, @Param('userId') userId: string): Promise<void> {
    await this.shopsService.removeStaff(shopId, userId);
  }
}
