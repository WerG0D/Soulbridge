import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SpotifyApiClient } from './spotify-api.client';
import { SpotifyController } from './spotify.controller';
import { SpotifyService } from './spotify.service';

@Module({
  imports: [AuthModule],
  controllers: [SpotifyController],
  providers: [SpotifyApiClient, SpotifyService],
  exports: [SpotifyService],
})
export class SpotifyModule {}
