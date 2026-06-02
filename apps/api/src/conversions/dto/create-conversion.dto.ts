import { ApiProperty } from '@nestjs/swagger';
import { Platform } from '@prisma/client';
import { IsEnum, IsNotEmpty, IsString } from 'class-validator';

export class CreateConversionDto {
  @ApiProperty({ enum: Platform })
  @IsEnum(Platform)
  sourcePlatform: Platform;

  @ApiProperty({ enum: Platform })
  @IsEnum(Platform)
  targetPlatform: Platform;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  sourcePlaylistId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  targetPlaylistName: string;
}
