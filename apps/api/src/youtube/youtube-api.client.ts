import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Platform } from '@prisma/client';
import { TokenEncryptionService } from '../auth/token-encryption.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class YoutubeApiClient {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenEncryption: TokenEncryptionService,
    private readonly config: ConfigService,
  ) {}

  async request<T>(userId: string, path: string, init?: RequestInit): Promise<T> {
    const token = await this.getAccessToken(userId);
    const response = await fetch(`https://www.googleapis.com/youtube/v3${path}`, {
      ...init,
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        ...init?.headers,
      },
    });
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`YouTube API ${response.status}: ${text}`);
    }
    return response.json() as Promise<T>;
  }

  async publicRequest<T>(path: string, init?: RequestInit): Promise<T> {
    const apiKey = this.config.get<string>('YOUTUBE_API_KEY');
    if (!apiKey) {
      throw new BadRequestException('YOUTUBE_API_KEY is required for public YouTube playlists');
    }
    const separator = path.includes('?') ? '&' : '?';
    const response = await fetch(
      `https://www.googleapis.com/youtube/v3${path}${separator}key=${encodeURIComponent(apiKey)}`,
      {
        ...init,
        headers: {
          'content-type': 'application/json',
          ...init?.headers,
        },
      },
    );
    if (!response.ok) {
      const text = await response.text();
      throw new BadRequestException(`YouTube public playlist request failed: ${text}`);
    }
    return response.json() as Promise<T>;
  }

  private async getAccessToken(userId: string) {
    const account = await this.prisma.connectedAccount.findUnique({
      where: { userId_platform: { userId, platform: Platform.YOUTUBE } },
    });
    if (!account) {
      throw new UnauthorizedException('YouTube account is not connected');
    }
    if (!account.expiresAt || account.expiresAt.getTime() > Date.now() + 60_000) {
      return this.tokenEncryption.decrypt(account.accessTokenEncrypted);
    }
    if (!account.refreshTokenEncrypted) {
      throw new UnauthorizedException(
        'YouTube refresh token is missing. Reconnect Google with prompt=consent.',
      );
    }
    const refreshToken = this.tokenEncryption.decrypt(account.refreshTokenEncrypted);
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: this.config.getOrThrow<string>('GOOGLE_CLIENT_ID'),
        client_secret: this.config.getOrThrow<string>('GOOGLE_CLIENT_SECRET'),
      }),
    });
    const tokens = (await response.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!response.ok || !tokens.access_token) {
      throw new UnauthorizedException('YouTube token refresh failed');
    }
    await this.prisma.connectedAccount.update({
      where: { id: account.id },
      data: {
        accessTokenEncrypted: this.tokenEncryption.encrypt(tokens.access_token),
        expiresAt: tokens.expires_in
          ? new Date(Date.now() + tokens.expires_in * 1000)
          : account.expiresAt,
      },
    });
    return tokens.access_token;
  }
}
