import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class PreviewPublicYoutubePlaylistDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  sourceUrl: string;
}
