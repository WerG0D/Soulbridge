import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreatePublicYoutubeConversionDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  sourceUrl: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  targetPlaylistName: string;

  @ApiProperty({ required: false, type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  selectedTrackIds?: string[];
}
