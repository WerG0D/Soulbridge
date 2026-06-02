import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUserId } from '../common/current-user-id.decorator';
import { ConversionsService } from './conversions.service';
import { CreateConversionDto } from './dto/create-conversion.dto';
import { CreatePublicSpotifyConversionDto } from './dto/create-public-spotify-conversion.dto';
import { CreatePublicYoutubeConversionDto } from './dto/create-public-youtube-conversion.dto';
import { PreviewPublicSpotifyPlaylistDto } from './dto/preview-public-spotify-playlist.dto';
import { PreviewPublicYoutubePlaylistDto } from './dto/preview-public-youtube-playlist.dto';
import { UpdateConversionItemDto } from './dto/update-conversion-item.dto';

@ApiTags('conversions')
@Controller('conversions')
export class ConversionsController {
  constructor(private readonly conversionsService: ConversionsService) {}

  @Post()
  create(@CurrentUserId() userId: string, @Body() dto: CreateConversionDto) {
    return this.conversionsService.create(userId, dto);
  }

  @Post('public-spotify-to-youtube')
  createPublicSpotifyToYoutube(
    @CurrentUserId() userId: string,
    @Body() dto: CreatePublicSpotifyConversionDto,
  ) {
    return this.conversionsService.createPublicSpotifyToYoutube(userId, dto);
  }

  @Post('public-spotify-preview')
  previewPublicSpotifyPlaylist(@Body() dto: PreviewPublicSpotifyPlaylistDto) {
    return this.conversionsService.previewPublicSpotifyPlaylist(dto.sourceUrl);
  }

  @Post('public-youtube-to-spotify')
  createPublicYoutubeToSpotify(
    @CurrentUserId() userId: string,
    @Body() dto: CreatePublicYoutubeConversionDto,
  ) {
    return this.conversionsService.createPublicYoutubeToSpotify(userId, dto);
  }

  @Post('public-youtube-preview')
  previewPublicYoutubePlaylist(@Body() dto: PreviewPublicYoutubePlaylistDto) {
    return this.conversionsService.previewPublicYoutubePlaylist(dto.sourceUrl);
  }

  @Get()
  list(@CurrentUserId() userId: string) {
    return this.conversionsService.list(userId);
  }

  @Get(':id')
  getById(@CurrentUserId() userId: string, @Param('id') id: string) {
    return this.conversionsService.getById(userId, id);
  }

  @Get(':id/items')
  getItems(@CurrentUserId() userId: string, @Param('id') id: string) {
    return this.conversionsService.getItems(userId, id);
  }

  @Patch(':id/items/:itemId')
  updateItem(
    @CurrentUserId() userId: string,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: UpdateConversionItemDto,
  ) {
    return this.conversionsService.updateItem(userId, id, itemId, dto);
  }

  @Post(':id/confirm')
  confirm(@CurrentUserId() userId: string, @Param('id') id: string) {
    return this.conversionsService.confirm(userId, id);
  }

  @Post(':id/retry')
  retry(@CurrentUserId() userId: string, @Param('id') id: string) {
    return this.conversionsService.retry(userId, id);
  }
}
