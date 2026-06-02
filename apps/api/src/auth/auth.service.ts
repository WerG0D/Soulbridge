import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConnectedAccount, Platform, User } from '@prisma/client';
import { randomBytes, timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { TokenEncryptionService } from './token-encryption.service';

type OAuthUserProfile = {
  providerUserId?: string;
  displayName?: string;
  email?: string;
  avatarUrl?: string;
};

type OAuthTokens = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  error_description?: string;
};

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly tokenEncryption: TokenEncryptionService,
  ) {}

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('User session is no longer valid');
    }
    return user;
  }

  async getAccounts(userId: string) {
    await this.getMe(userId);
    const accounts = await this.prisma.connectedAccount.findMany({
      where: { userId },
      orderBy: { platform: 'asc' },
    });
    return accounts.map((account) => this.publicAccount(account));
  }

  async connectMockAccount(userId: string, platform: Platform) {
    await this.getMe(userId);
    const account = await this.prisma.connectedAccount.upsert({
      where: { userId_platform: { userId, platform } },
      update: {
        accessTokenEncrypted: this.tokenEncryption.encrypt(`${platform}:mock-access`),
        refreshTokenEncrypted: this.tokenEncryption.encrypt(`${platform}:mock-refresh`),
        scopes: 'mock',
      },
      create: {
        userId,
        platform,
        providerUserId: `${platform.toLowerCase()}-mock`,
        displayName: `${platform} Mock`,
        accessTokenEncrypted: this.tokenEncryption.encrypt(`${platform}:mock-access`),
        refreshTokenEncrypted: this.tokenEncryption.encrypt(`${platform}:mock-refresh`),
        scopes: 'mock',
      },
    });
    return { user: await this.getMe(userId), account };
  }

  async handleSpotifyCallback(sessionUserId: string | undefined, code?: string) {
    if (!code) {
      throw new BadRequestException('Spotify authorization code is required');
    }
    const redirectUri =
      this.config.get<string>('SPOTIFY_REDIRECT_URI') ??
      'http://localhost:3333/auth/spotify/callback';
    const clientId = this.required('SPOTIFY_CLIENT_ID');
    const clientSecret = this.required('SPOTIFY_CLIENT_SECRET');
    const tokenResponse = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
      }),
    });
    const tokens = await this.readOAuthResponse<OAuthTokens>(
      tokenResponse,
      'Spotify token exchange failed',
    );
    if (!tokenResponse.ok || !tokens.access_token) {
      throw new BadRequestException(tokens.error_description ?? 'Spotify token exchange failed');
    }

    const profileResponse = await fetch('https://api.spotify.com/v1/me', {
      headers: { authorization: `Bearer ${tokens.access_token}` },
    });
    const profile = await this.readOAuthResponse<{
      id?: string;
      display_name?: string;
      email?: string;
      images?: Array<{ url: string }>;
    }>(profileResponse, 'Spotify profile request failed');
    const normalizedProfile: OAuthUserProfile = {
      providerUserId: profile.id,
      displayName: profile.display_name,
      email: profile.email,
      avatarUrl: profile.images?.[0]?.url,
    };

    return this.saveOAuthAccount(sessionUserId, Platform.SPOTIFY, normalizedProfile, tokens);
  }

  async handleGoogleCallback(sessionUserId: string | undefined, code?: string) {
    if (!code) {
      throw new BadRequestException('Google authorization code is required');
    }
    const redirectUri =
      this.config.get<string>('GOOGLE_REDIRECT_URI') ??
      'http://localhost:3333/auth/google/callback';
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
        client_id: this.required('GOOGLE_CLIENT_ID'),
        client_secret: this.required('GOOGLE_CLIENT_SECRET'),
      }),
    });
    const tokens = await this.readOAuthResponse<OAuthTokens>(
      tokenResponse,
      'Google token exchange failed',
    );
    if (!tokenResponse.ok || !tokens.access_token) {
      throw new BadRequestException(tokens.error_description ?? 'Google token exchange failed');
    }

    const profileResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { authorization: `Bearer ${tokens.access_token}` },
    });
    const profile = await this.readOAuthResponse<{
      sub?: string;
      name?: string;
      email?: string;
      picture?: string;
    }>(profileResponse, 'Google profile request failed');
    const normalizedProfile: OAuthUserProfile = {
      providerUserId: profile.sub,
      displayName: profile.name,
      email: profile.email,
      avatarUrl: profile.picture,
    };

    return this.saveOAuthAccount(sessionUserId, Platform.YOUTUBE, normalizedProfile, tokens);
  }

  spotifyLoginUrl() {
    const clientId = this.config.get<string>('SPOTIFY_CLIENT_ID');
    const redirectUri =
      this.config.get<string>('SPOTIFY_REDIRECT_URI') ??
      'http://localhost:3333/auth/spotify/callback';
    const scopes = [
      'user-read-email',
      'user-read-private',
      'playlist-read-private',
      'playlist-read-collaborative',
      'playlist-modify-public',
      'playlist-modify-private',
    ].join(' ');
    const state = this.createOAuthState();
    if (!clientId) {
      return {
        url: `${this.config.get<string>('APP_URL') ?? 'http://localhost:3000'}/connect?mock=spotify`,
        state,
      };
    }
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      scope: scopes,
      redirect_uri: redirectUri,
      show_dialog: 'true',
      state,
    });
    return { url: `https://accounts.spotify.com/authorize?${params.toString()}`, state };
  }

  googleLoginUrl() {
    const clientId = this.config.get<string>('GOOGLE_CLIENT_ID');
    const redirectUri =
      this.config.get<string>('GOOGLE_REDIRECT_URI') ??
      'http://localhost:3333/auth/google/callback';
    const scopes = [
      'openid',
      'email',
      'profile',
      'https://www.googleapis.com/auth/youtube',
    ].join(' ');
    const state = this.createOAuthState();
    if (!clientId) {
      return {
        url: `${this.config.get<string>('APP_URL') ?? 'http://localhost:3000'}/connect?mock=youtube`,
        state,
      };
    }
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      scope: scopes,
      redirect_uri: redirectUri,
      access_type: 'offline',
      prompt: 'consent',
      state,
    });
    return { url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`, state };
  }

  frontendRedirectUrl(platform: Platform) {
    const appUrl = this.config.get<string>('APP_URL') ?? 'http://localhost:3000';
    const url = new URL(appUrl);
    url.searchParams.set('connected', platform.toLowerCase());
    return url.toString();
  }

  validateOAuthState(expected?: string, received?: string) {
    if (!expected || !received) {
      throw new BadRequestException('OAuth state is missing');
    }
    const expectedBuffer = Buffer.from(expected);
    const receivedBuffer = Buffer.from(received);
    if (
      expectedBuffer.length !== receivedBuffer.length ||
      !timingSafeEqual(expectedBuffer, receivedBuffer)
    ) {
      throw new BadRequestException('OAuth state is invalid');
    }
  }

  private async saveOAuthAccount(
    sessionUserId: string | undefined,
    platform: Platform,
    profile: OAuthUserProfile,
    tokens: OAuthTokens,
  ) {
    if (!profile.providerUserId) {
      throw new BadRequestException(`${platform} profile id was not returned`);
    }

    const existingAccount = await this.prisma.connectedAccount.findFirst({
      where: { platform, providerUserId: profile.providerUserId },
      include: { user: true },
    });

    if (sessionUserId && existingAccount && existingAccount.userId !== sessionUserId) {
      throw new BadRequestException('This provider account is already connected to another user');
    }

    const user = await this.resolveOAuthUser(sessionUserId, existingAccount?.user, profile);
    await this.updateUserProfile(user.id, profile);

    const account = await this.prisma.connectedAccount.upsert({
      where: { userId_platform: { userId: user.id, platform } },
      update: this.accountData(platform, profile, tokens),
      create: {
        userId: user.id,
        platform,
        ...this.accountData(platform, profile, tokens),
      },
    });

    return { user: await this.getMe(user.id), account };
  }

  private async resolveOAuthUser(
    sessionUserId: string | undefined,
    existingAccountUser: User | undefined,
    profile: OAuthUserProfile,
  ) {
    if (sessionUserId) {
      const sessionUser = await this.prisma.user.findUnique({ where: { id: sessionUserId } });
      if (!sessionUser) {
        throw new UnauthorizedException('User session is no longer valid');
      }
      return sessionUser;
    }

    if (existingAccountUser) {
      return existingAccountUser;
    }

    if (profile.email) {
      const emailUser = await this.prisma.user.findUnique({ where: { email: profile.email } });
      if (emailUser) {
        return emailUser;
      }
    }

    return this.prisma.user.create({
      data: {
        email: profile.email,
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl,
      },
    });
  }

  private async updateUserProfile(userId: string, profile: OAuthUserProfile) {
    const current = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!current) {
      throw new UnauthorizedException('User session is no longer valid');
    }

    let email = current.email;
    if (!email && profile.email) {
      const owner = await this.prisma.user.findUnique({ where: { email: profile.email } });
      if (!owner || owner.id === userId) {
        email = profile.email;
      }
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: {
        email,
        displayName: current.displayName ?? profile.displayName,
        avatarUrl: current.avatarUrl ?? profile.avatarUrl,
      },
    });
  }

  private accountData(platform: Platform, profile: OAuthUserProfile, tokens: OAuthTokens) {
    if (!tokens.access_token) {
      throw new BadRequestException(`${platform} access token was not returned`);
    }
    return {
      providerUserId: profile.providerUserId,
      displayName: profile.displayName,
      email: profile.email,
      avatarUrl: profile.avatarUrl,
      accessTokenEncrypted: this.tokenEncryption.encrypt(tokens.access_token),
      refreshTokenEncrypted: tokens.refresh_token
        ? this.tokenEncryption.encrypt(tokens.refresh_token)
        : undefined,
      expiresAt: tokens.expires_in ? new Date(Date.now() + tokens.expires_in * 1000) : undefined,
      scopes: tokens.scope,
    };
  }

  private publicAccount(account: ConnectedAccount) {
    return {
      id: account.id,
      userId: account.userId,
      platform: account.platform,
      providerUserId: account.providerUserId,
      displayName: account.displayName,
      email: account.email,
      avatarUrl: account.avatarUrl,
      expiresAt: account.expiresAt,
      scopes: account.scopes,
      createdAt: account.createdAt,
      updatedAt: account.updatedAt,
    };
  }

  private createOAuthState() {
    return randomBytes(32).toString('base64url');
  }

  private required(key: string) {
    const value = this.config.get<string>(key);
    if (!value) {
      throw new BadRequestException(`${key} is required`);
    }
    return value;
  }

  private async readOAuthResponse<T>(response: Response, fallbackMessage: string) {
    const text = await response.text();
    let payload: unknown = {};
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = { error_description: text };
      }
    }

    if (!response.ok) {
      const message =
        this.oauthErrorMessage(payload) ?? `${fallbackMessage} (${response.status})`;
      throw new BadRequestException(message);
    }

    return payload as T;
  }

  private oauthErrorMessage(payload: unknown) {
    if (!payload || typeof payload !== 'object') {
      return undefined;
    }
    const record = payload as Record<string, unknown>;
    for (const key of ['error_description', 'error', 'message']) {
      const value = record[key];
      if (typeof value === 'string' && value.trim()) {
        return value;
      }
    }
    return undefined;
  }
}
