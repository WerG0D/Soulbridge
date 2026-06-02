import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUserId } from '../common/current-user-id.decorator';
import { SpotifyService } from './spotify.service';

@ApiTags('spotify')
@Controller('spotify')
export class SpotifyController {
  constructor(private readonly spotifyService: SpotifyService) {}

  @Get('playlists')
  getPlaylists(@CurrentUserId() userId: string) {
    return this.spotifyService.getUserPlaylists(userId);
  }

  @Get('playlists/:id/tracks')
  getTracks(@CurrentUserId() userId: string, @Param('id') id: string) {
    return this.spotifyService.getPlaylistTracks(userId, id);
  }
}
