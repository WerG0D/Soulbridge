import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { YoutubeApiClient } from './youtube-api.client';
import { YoutubeController } from './youtube.controller';
import { YoutubeService } from './youtube.service';

@Module({
  imports: [AuthModule],
  controllers: [YoutubeController],
  providers: [YoutubeApiClient, YoutubeService],
  exports: [YoutubeService],
})
export class YoutubeModule {}
