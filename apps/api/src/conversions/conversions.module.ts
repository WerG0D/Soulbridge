import { Module } from '@nestjs/common';
import { JobsModule } from '../jobs/jobs.module';
import { SpotifyModule } from '../spotify/spotify.module';
import { YoutubeModule } from '../youtube/youtube.module';
import { ConversionsController } from './conversions.controller';
import { ConversionsService } from './conversions.service';

@Module({
  imports: [JobsModule, SpotifyModule, YoutubeModule],
  controllers: [ConversionsController],
  providers: [ConversionsService],
  exports: [ConversionsService],
})
export class ConversionsModule {}
