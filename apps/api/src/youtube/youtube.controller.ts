import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUserId } from '../common/current-user-id.decorator';
import { YoutubeService } from './youtube.service';

@ApiTags('youtube')
@Controller('youtube')
export class YoutubeController {
  constructor(private readonly youtubeService: YoutubeService) {}

  @Get('playlists')
  getPlaylists(@CurrentUserId() userId: string) {
    return this.youtubeService.getUserPlaylists(userId);
  }

  @Get('playlists/:id/items')
  getItems(@CurrentUserId() userId: string, @Param('id') id: string) {
    return this.youtubeService.getPlaylistItems(userId, id);
  }
}
