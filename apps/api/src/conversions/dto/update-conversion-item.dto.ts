import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNumber, IsOptional, IsString } from 'class-validator';

export class UpdateConversionItemDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  selectedTargetId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  selectedTargetTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  selectedTargetUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  matchScore?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  ignored?: boolean;
}
