import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { PasswordResetService } from './password-reset.service';
import { EmailVerificationService } from './email-verification.service';
import { PhoneVerificationService } from './phone-verification.service';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../common/types/authenticated-user';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { OperationRateLimitGuard, RateLimit } from '../../common/guards/operation-rate-limit.guard';
import { AuthRateLimitGuard } from './guards/auth-rate-limit.guard';
import {
  loginSchema,
  LoginDto,
  refreshSchema,
  RefreshDto,
  registerSchema,
  RegisterDto,
  googleLoginSchema,
  GoogleLoginDto,
  forgotPasswordSchema,
  ForgotPasswordDto,
  resetPasswordSchema,
  ResetPasswordDto,
  verifyEmailSchema,
  VerifyEmailDto,
  resendVerificationSchema,
  ResendVerificationDto,
  resendPhoneVerificationSchema,
  ResendPhoneVerificationDto,
  verifyPhoneSchema,
  VerifyPhoneDto,
} from './dto/auth.schemas';
import { UserResponse } from '../users/dto/user-response';
import { TokenPair } from './token.service';
import { FakeEmailVerificationMailer } from './mailers/fake-email-verification.mailer';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly passwordResetService: PasswordResetService,
    private readonly emailVerificationService: EmailVerificationService,
    private readonly phoneVerificationService: PhoneVerificationService,
    private readonly fakeMailer: FakeEmailVerificationMailer,
    private readonly configService: ConfigService,
  ) {}

  @Public()
  @UseGuards(AuthRateLimitGuard)
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  register(@Body(new ZodValidationPipe(registerSchema)) dto: RegisterDto): Promise<UserResponse> {
    return this.authService.register(dto);
  }

  @Public()
  @UseGuards(AuthRateLimitGuard)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(
    @Body(new ZodValidationPipe(loginSchema)) dto: LoginDto,
  ): Promise<TokenPair & { user: UserResponse }> {
    return this.authService.login(dto);
  }

  @Public()
  @UseGuards(AuthRateLimitGuard)
  @Post('google')
  @HttpCode(HttpStatus.OK)
  loginWithGoogle(
    @Body(new ZodValidationPipe(googleLoginSchema)) dto: GoogleLoginDto,
  ): Promise<TokenPair & { user: UserResponse }> {
    return this.authService.loginWithGoogle(dto);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(@Body(new ZodValidationPipe(refreshSchema)) dto: RefreshDto): Promise<TokenPair> {
    return this.authService.refresh(dto);
  }

  @Public()
  @UseGuards(AuthRateLimitGuard)
  @Post('forgot-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  forgotPassword(
    @Body(new ZodValidationPipe(forgotPasswordSchema)) dto: ForgotPasswordDto,
  ): Promise<void> {
    return this.passwordResetService.request(dto);
  }

  @Public()
  @UseGuards(AuthRateLimitGuard)
  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  resetPassword(
    @Body(new ZodValidationPipe(resetPasswordSchema)) dto: ResetPasswordDto,
  ): Promise<void> {
    return this.passwordResetService.reset(dto);
  }

  @Public()
  @UseGuards(AuthRateLimitGuard)
  @Post('verify-email')
  @HttpCode(HttpStatus.NO_CONTENT)
  verifyEmail(@Body(new ZodValidationPipe(verifyEmailSchema)) dto: VerifyEmailDto): Promise<void> {
    return this.emailVerificationService.verify(dto);
  }

  @Public()
  @UseGuards(AuthRateLimitGuard)
  @Post('resend-verification')
  @HttpCode(HttpStatus.NO_CONTENT)
  resendVerification(
    @Body(new ZodValidationPipe(resendVerificationSchema)) dto: ResendVerificationDto,
  ): Promise<void> {
    return this.emailVerificationService.resend(dto);
  }

  @UseGuards(OperationRateLimitGuard)
  @RateLimit({ points: 3, duration: 600, keyPrefix: 'phone-resend' })
  @Post('phone/resend')
  @HttpCode(HttpStatus.NO_CONTENT)
  async resendPhoneVerification(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(resendPhoneVerificationSchema)) dto: ResendPhoneVerificationDto,
  ): Promise<void> {
    return this.phoneVerificationService.resendForUser(user.id, dto.phone);
  }

  @UseGuards(OperationRateLimitGuard)
  @RateLimit({ points: 10, duration: 600, keyPrefix: 'phone-verify' })
  @Post('phone/verify')
  @HttpCode(HttpStatus.NO_CONTENT)
  async verifyPhone(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(verifyPhoneSchema)) dto: VerifyPhoneDto,
  ): Promise<void> {
    return this.phoneVerificationService.verifyForUser(user.id, dto.code);
  }

  @Public()
  @Get('debug/verification-codes')
  @HttpCode(HttpStatus.OK)
  getVerificationCodes(@Query('email') email?: string) {
    if (this.configService.get<string>('NODE_ENV') === 'production') {
      throw new NotFoundException();
    }
    if (email) {
      return {
        email,
        codes: this.fakeMailer.sent.filter(e => e.recipientEmail.toLowerCase() === email.toLowerCase()),
      };
    }
    return {
      all_sent_codes: this.fakeMailer.sent,
    };
  }
}
