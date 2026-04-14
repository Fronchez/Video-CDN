import { Body, Controller, ForbiddenException, Get, Post, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Request, Response } from 'express';
import { AuthService } from '../auth.service';
import { LoginDto, RegisterDto, ResetPasswordConfirmDto, ResetPasswordRequestDto } from '../dto';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { CurrentUser } from '../decorators/current-user.decorator';
import { AuthUser } from '../types';
import { Throttle } from '@nestjs/throttler';
import { getCookieOptions, isProduction, parseBoolean } from '../runtime-config';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async register(@Body() dto: RegisterDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    if (!parseBoolean(process.env.AUTH_ALLOW_PUBLIC_REGISTRATION, false)) {
      throw new ForbiddenException('Public registration is disabled');
    }
    const tokens = await this.authService.register(dto, req.ip, req.headers['user-agent']);
    this.attachCookies(res, tokens);
    return this.buildAuthResponse(tokens);
  }

  @Post('login')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const tokens = await this.authService.login(dto, req.ip, req.headers['user-agent']);
    this.attachCookies(res, tokens);
    return this.buildAuthResponse(tokens);
  }

  @Post('refresh')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const refreshToken = req.body?.refreshToken ?? req.cookies?.refreshToken;
    if (!refreshToken) {
      throw new UnauthorizedException('Missing refresh token');
    }
    const tokens = await this.authService.refresh(refreshToken, req.ip, req.headers['user-agent']);
    this.attachCookies(res, tokens);
    return this.buildAuthResponse(tokens);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.authService.me(user.id);
  }

  @Post('password/reset')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  requestReset(@Body() dto: ResetPasswordRequestDto) {
    return this.authService.requestPasswordReset(dto.email);
  }

  @Post('password/confirm')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  confirmReset(@Body() dto: ResetPasswordConfirmDto) {
    return this.authService.confirmPasswordReset(dto.email, dto.token, dto.password);
  }

  @Post('logout')
  logout(@Res({ passthrough: true }) res: Response) {
    const cookieOptions = getCookieOptions();
    res.clearCookie('accessToken', cookieOptions);
    res.clearCookie('refreshToken', cookieOptions);
    return { success: true };
  }

  private attachCookies(res: Response, tokens: { accessToken: string; refreshToken: string }) {
    const cookieOptions = getCookieOptions();
    res.cookie('accessToken', tokens.accessToken, { ...cookieOptions, maxAge: 15 * 60 * 1000 });
    res.cookie('refreshToken', tokens.refreshToken, { ...cookieOptions, maxAge: 30 * 24 * 60 * 60 * 1000 });
  }

  private buildAuthResponse(tokens: { accessToken: string; refreshToken: string }) {
    const exposeTokens = parseBoolean(process.env.AUTH_EXPOSE_TOKENS_IN_RESPONSE, !isProduction());
    if (exposeTokens) {
      return tokens;
    }

    return { success: true };
  }
}
