import { Controller, Get, Post, Query, Redirect, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Platform } from '@prisma/client';
import type { Request, Response } from 'express';
import { CurrentUserId } from '../common/current-user-id.decorator';
import { AuthService } from './auth.service';
import {
  clearSessionCookie,
  getSignedSessionUserId,
  googleStateCookieName,
  secureCookieOptions,
  setSessionCookie,
  spotifyStateCookieName,
} from './session-cookie';

type OAuthStateCookie = {
  state: string;
  userId?: string;
};

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get('spotify/login')
  @Redirect()
  spotifyLogin(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const login = this.authService.spotifyLoginUrl();
    response.cookie(
      spotifyStateCookieName,
      this.createStateCookie(login.state, getSignedSessionUserId(request)),
      secureCookieOptions(1000 * 60 * 10),
    );
    return { url: login.url };
  }

  @Get('spotify/callback')
  @Redirect()
  async spotifyCallback(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Query('code') code?: string,
    @Query('state') state?: string,
  ) {
    const signedCookies = request.signedCookies as Record<string, string | undefined>;
    const stateCookie = this.parseStateCookie(signedCookies?.[spotifyStateCookieName]);
    this.authService.validateOAuthState(stateCookie.state, state);
    const result = await this.authService.handleSpotifyCallback(stateCookie.userId, code);
    setSessionCookie(response, result.user.id);
    response.clearCookie(spotifyStateCookieName, secureCookieOptions(0));
    return { url: this.authService.frontendRedirectUrl(Platform.SPOTIFY) };
  }

  @Get('google/login')
  @Redirect()
  googleLogin(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const login = this.authService.googleLoginUrl();
    response.cookie(
      googleStateCookieName,
      this.createStateCookie(login.state, getSignedSessionUserId(request)),
      secureCookieOptions(1000 * 60 * 10),
    );
    return { url: login.url };
  }

  @Get('google/callback')
  @Redirect()
  async googleCallback(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Query('code') code?: string,
    @Query('state') state?: string,
  ) {
    const signedCookies = request.signedCookies as Record<string, string | undefined>;
    const stateCookie = this.parseStateCookie(signedCookies?.[googleStateCookieName]);
    this.authService.validateOAuthState(stateCookie.state, state);
    const result = await this.authService.handleGoogleCallback(stateCookie.userId, code);
    setSessionCookie(response, result.user.id);
    response.clearCookie(googleStateCookieName, secureCookieOptions(0));
    return { url: this.authService.frontendRedirectUrl(Platform.YOUTUBE) };
  }

  @Get('me')
  getMe(@CurrentUserId() userId: string) {
    return this.authService.getMe(userId);
  }

  @Get('accounts')
  getAccounts(@CurrentUserId() userId: string) {
    return this.authService.getAccounts(userId);
  }

  @Post('logout')
  logout(@Res({ passthrough: true }) response: Response) {
    clearSessionCookie(response);
    return { ok: true };
  }

  private createStateCookie(state: string, userId?: string) {
    return JSON.stringify({ state, userId });
  }

  private parseStateCookie(value?: string): OAuthStateCookie {
    if (!value) {
      return { state: '' };
    }
    try {
      const parsed = JSON.parse(value) as Partial<OAuthStateCookie>;
      return {
        state: typeof parsed.state === 'string' ? parsed.state : '',
        userId: typeof parsed.userId === 'string' ? parsed.userId : undefined,
      };
    } catch {
      return { state: '' };
    }
  }
}
