import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { MatchingModule } from '../matching/matching.module';
import { SpotifyModule } from '../spotify/spotify.module';
import { YoutubeModule } from '../youtube/youtube.module';
import { ConversionProcessor } from './conversion.processor';
import { CONVERSION_QUEUE, JobsService } from './jobs.service';

@Module({
  imports: [
    BullModule.registerQueue({
      name: CONVERSION_QUEUE,
    }),
    SpotifyModule,
    YoutubeModule,
    MatchingModule,
  ],
  providers: [JobsService, ConversionProcessor],
  exports: [JobsService],
})
export class JobsModule {}
