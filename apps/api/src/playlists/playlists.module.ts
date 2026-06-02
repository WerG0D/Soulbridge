import { Module } from '@nestjs/common';
import { SpotifyModule } from '../spotify/spotify.module';
import { YoutubeModule } from '../youtube/youtube.module';
import { PlaylistsController } from './playlists.controller';

@Module({
  imports: [SpotifyModule, YoutubeModule],
  controllers: [PlaylistsController],
})
export class PlaylistsModule {}
