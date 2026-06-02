import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Platform } from '@prisma/client';
import { TokenEncryptionService } from '../auth/token-encryption.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SpotifyApiClient {
  private appAccessToken?: { token: string; expiresAt: number };

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenEncryption: TokenEncryptionService,
    private readonly config: ConfigService,
  ) {}

  async request<T>(userId: string, path: string, init?: RequestInit): Promise<T> {
    const token = await this.getAccessToken(userId);
    const response = await fetch(`https://api.spotify.com/v1${path}`, {
      ...init,
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        ...init?.headers,
      },
    });
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Spotify API ${response.status}: ${text}`);
    }
    return response.json() as Promise<T>;
  }

  async publicRequest<T>(path: string, init?: RequestInit): Promise<T> {
    const token = await this.getClientCredentialsToken();
    const response = await fetch(`https://api.spotify.com/v1${path}`, {
      ...init,
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        ...init?.headers,
      },
    });
    if (!response.ok) {
      const text = await response.text();
      throw new BadRequestException(`Spotify public playlist request failed: ${text}`);
    }
    return response.json() as Promise<T>;
  }

  private async getAccessToken(userId: string) {
    const account = await this.prisma.connectedAccount.findUnique({
      where: { userId_platform: { userId, platform: Platform.SPOTIFY } },
    });
    if (!account) {
      throw new UnauthorizedException('Spotify account is not connected');
    }
    if (!account.expiresAt || account.expiresAt.getTime() > Date.now() + 60_000) {
      return this.tokenEncryption.decrypt(account.accessTokenEncrypted);
    }
    if (!account.refreshTokenEncrypted) {
      throw new UnauthorizedException('Spotify refresh token is missing');
    }
    const refreshToken = this.tokenEncryption.decrypt(account.refreshTokenEncrypted);
    const clientId = this.config.getOrThrow<string>('SPOTIFY_CLIENT_ID');
    const clientSecret = this.config.getOrThrow<string>('SPOTIFY_CLIENT_SECRET');
    const response = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken }),
    });
    const tokens = (await response.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!response.ok || !tokens.access_token) {
      throw new UnauthorizedException('Spotify token refresh failed');
    }
    await this.prisma.connectedAccount.update({
      where: { id: account.id },
      data: {
        accessTokenEncrypted: this.tokenEncryption.encrypt(tokens.access_token),
        refreshTokenEncrypted: tokens.refresh_token
          ? this.tokenEncryption.encrypt(tokens.refresh_token)
          : account.refreshTokenEncrypted,
        expiresAt: tokens.expires_in
          ? new Date(Date.now() + tokens.expires_in * 1000)
          : account.expiresAt,
      },
    });
    return tokens.access_token;
  }

  private async getClientCredentialsToken() {
    if (this.appAccessToken && this.appAccessToken.expiresAt > Date.now() + 60_000) {
      return this.appAccessToken.token;
    }
    const clientId = this.config.getOrThrow<string>('SPOTIFY_CLIENT_ID');
    const clientSecret = this.config.getOrThrow<string>('SPOTIFY_CLIENT_SECRET');
    const response = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      },
      body: new URLSearchParams({ grant_type: 'client_credentials' }),
    });
    const tokens = (await response.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!response.ok || !tokens.access_token) {
      throw new UnauthorizedException('Spotify client credentials token request failed');
    }
    this.appAccessToken = {
      token: tokens.access_token,
      expiresAt: Date.now() + (tokens.expires_in ?? 3600) * 1000,
    };
    return this.appAccessToken.token;
  }
}
