import { Controller, Get, NotFoundException, Query } from '@nestjs/common';
import { userSearchQuerySchema, UserSearchQueryDto } from '@mezzo/shared-types';
import { ReferralSummary, UsersService } from './users.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AuthenticatedUser } from '../../common/types/authenticated-user';
import { UserRole } from './entities/user-role.enum';
import { toUserResponse, UserResponse } from './dto/user-response';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  async me(@CurrentUser() currentUser: AuthenticatedUser): Promise<UserResponse> {
    const user = await this.usersService.findById(currentUser.id);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const avatarUrl = await this.usersService.resolveAvatarUrl(user);
    return toUserResponse(user, avatarUrl);
  }

  @Get('me/referral')
  referral(@CurrentUser() currentUser: AuthenticatedUser): Promise<ReferralSummary> {
    return this.usersService.getReferralSummary(currentUser.id);
  }

  @Get()
  @Roles(UserRole.ADMIN)
  async findAll(): Promise<UserResponse[]> {
    const users = await this.usersService.findAll();
    const userResponses = await Promise.all(
      users.map(async (user) => {
        const avatarUrl = await this.usersService.resolveAvatarUrl(user);
        return toUserResponse(user, avatarUrl);
      }),
    );
    return userResponses;
  }

  @Get('search')
  @Roles(UserRole.STAFF, UserRole.ADMIN)
  async search(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Query(new ZodValidationPipe(userSearchQuerySchema)) query: UserSearchQueryDto,
  ): Promise<Array<{ id: string; email: string; emailVerified: boolean }>> {
    const { items } = await this.usersService.search({
      q: query.q,
      role: currentUser.role === UserRole.ADMIN ? (query.role as UserRole) : UserRole.USER,
      page: 1,
      pageSize: 10,
    });

    return items
      .filter((user) => user.emailVerifiedAt !== null)
      .map((user) => ({
        id: user.id,
        email: user.email,
        emailVerified: true,
      }));
  }
}
