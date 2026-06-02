import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class PreviewPublicSpotifyPlaylistDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  sourceUrl: string;
}
