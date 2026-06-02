import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUserId } from '../common/current-user-id.decorator';
import { SpotifyService } from '../spotify/spotify.service';
import { YoutubeService } from '../youtube/youtube.service';

@ApiTags('playlists')
@Controller('playlists')
export class PlaylistsController {
  constructor(
    private readonly spotifyService: SpotifyService,
    private readonly youtubeService: YoutubeService,
  ) {}

  @Get()
  async list(@CurrentUserId() userId: string, @Query('platform') platform?: string) {
    if (platform === 'SPOTIFY') {
      return this.spotifyService.getUserPlaylists(userId);
    }
    if (platform === 'YOUTUBE') {
      return this.youtubeService.getUserPlaylists(userId);
    }
    const [spotify, youtube] = await Promise.all([
      this.spotifyService.getUserPlaylists(userId),
      this.youtubeService.getUserPlaylists(userId),
    ]);
    return [...spotify, ...youtube];
  }
}
