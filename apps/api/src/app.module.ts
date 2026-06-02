import { Module } from '@nestjs/common';
import { ConfigModule as NestConfigModule, ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { SpotifyModule } from './spotify/spotify.module';
import { YoutubeModule } from './youtube/youtube.module';
import { PlaylistsModule } from './playlists/playlists.module';
import { ConversionsModule } from './conversions/conversions.module';
import { MatchingModule } from './matching/matching.module';
import { JobsModule } from './jobs/jobs.module';
import { PrismaModule } from './prisma/prisma.module';
import { CommonModule } from './common/common.module';
import { ConfigModule as SoulBridgeConfigModule } from './config/config.module';

@Module({
  imports: [
    NestConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
    }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          url: config.get<string>('REDIS_URL') ?? 'redis://localhost:6379',
        },
      }),
    }),
    CommonModule,
    SoulBridgeConfigModule,
    PrismaModule,
    AuthModule,
    UsersModule,
    SpotifyModule,
    YoutubeModule,
    PlaylistsModule,
    MatchingModule,
    JobsModule,
    ConversionsModule,
  ],
})
export class AppModule {}
